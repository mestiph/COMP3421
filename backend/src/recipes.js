const express = require('express');
const db = require('./db');
const { requireAuth, optionalAuth } = require('./auth');

const router = express.Router();

// 把数据库内容转成前端卡片需要的字段
function toCard(row, favSet) {
  return {
    id: row.id,
    title: row.title,
    blurb: row.blurb,
    minutes: row.minutes,
    serves: row.serves,
    image: row.image,
    is_favorited: favSet.has(row.id),
  };
}

function favoriteIdSet(userId) {
  if (!userId) return new Set();
  const rows = db.prepare('SELECT recipe_id FROM favorites WHERE user_id = ?').all(userId);
  return new Set(rows.map((r) => r.recipe_id));
}

const ORDER_BY = {
    featured: ' ORDER BY r.is_featured DESC, r.id ASC',
    quick: ' ORDER BY r.minutes ASC, r.title ASC',
    az: ' ORDER BY r.title COLLATE NOCASE ASC',
};

const INGREDIENT_MATCH = `(i.name = ?
  OR i.name LIKE ? || ' %'
  OR i.name LIKE '% ' || ?
  OR i.name LIKE '% ' || ? || ' %')`;

function ingredientExists(keyword) {
    return {
        sql: `EXISTS (SELECT 1 FROM ingredients i WHERE i.recipe_id = r.id AND ${INGREDIENT_MATCH})`,
        params: [keyword, keyword, keyword, keyword],
    };
}

function queryRecipes({ q, ingredients, sort, mode }) {
    let sql = 'SELECT r.* FROM recipes r WHERE 1 = 1';
    const params = [];

    if (q) {
        sql += ' AND r.title LIKE ?';
        params.push(`%${q}%`);
    }

    if (ingredients.length > 0) {
        const parts = ingredients.map(ingredientExists);
        const joiner = mode === 'all' ? ' AND ' : ' OR ';
        sql += ` AND (${parts.map((p) => p.sql).join(joiner)})`;
        for (const p of parts) params.push(...p.params);
    }

    sql += ORDER_BY[sort] || ORDER_BY.featured;
    return db.prepare(sql).all(...params);
}

// GET /api/recipes - 列表
router.get('/', optionalAuth, (req, res) => {
  const q = String(req.query.q || '').trim();
  const ingredients = String(req.query.ingredients || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const sort = ['featured', 'quick', 'az'].includes(req.query.sort) ? req.query.sort : 'featured';

  // 先按包含每一道输入的食材查
  let rows = queryRecipes({ q, ingredients, sort, mode: 'all' });
  let match = ingredients.length > 0 ? 'all' : 'none';

  // 一道都没有，退回"含任意一种"
  if (ingredients.length > 0 && rows.length === 0) {
    rows = queryRecipes({ q, ingredients, sort, mode: 'any' });
    match = rows.length > 0 ? 'partial' : 'none';
  }

  const favSet = favoriteIdSet(req.user?.id);
  res.json({ recipes: rows.map((r) => toCard(r, favSet)), match, total: rows.length });
});

// GET /api/recipes/:id - 详情
router.get('/:id', optionalAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid recipe id' });

  const row = db.prepare('SELECT * FROM recipes WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ error: 'Recipe not found' });

  const ingredients = db
    .prepare('SELECT name FROM ingredients WHERE recipe_id = ?')
    .all(id)
    .map((r) => r.name);

  const steps = db
    .prepare('SELECT content FROM steps WHERE recipe_id = ? ORDER BY position ASC')
    .all(id)
    .map((r) => r.content);

  res.json({
    ...toCard(row, favoriteIdSet(req.user?.id)),
    is_featured: !!row.is_featured,
    ingredients,
    steps,
  });
});

// POST /api/recipes/:id/favorite —— 加收藏
router.post('/:id/favorite', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid recipe id' });
  if (!db.prepare('SELECT id FROM recipes WHERE id = ?').get(id)) {
    return res.status(404).json({ error: 'Recipe not found' });
  }
  db.prepare('INSERT OR IGNORE INTO favorites (user_id, recipe_id) VALUES (?, ?)').run(req.user.id, id);
  res.json({ is_favorited: true });
});

// DELETE /api/recipes/:id/favorite —— 取消收藏
router.delete('/:id/favorite', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM favorites WHERE user_id = ? AND recipe_id = ?').run(req.user.id, id);
  res.json({ is_favorited: false });
});

// POST /api/recipes —— 新建（要登录）
router.post('/', requireAuth, (req, res) => {
  const body = req.body || {};
  const title = String(body.title || '').trim();
  if (!title) return res.status(400).json({ error: 'Title is required' });

  const blurb = String(body.blurb || '');
  const minutes = Number.isFinite(Number(body.minutes)) ? Number(body.minutes) : 0;
  const serves = Number.isFinite(Number(body.serves)) ? Number(body.serves) : 1;
  const image = String(body.image || '');

  const ingredients = Array.isArray(body.ingredients)
    ? body.ingredients.map((s) => String(s).trim().toLowerCase()).filter(Boolean)
    : [];
  const steps = Array.isArray(body.steps)
    ? body.steps.map((s) => String(s).trim()).filter(Boolean)
    : [];

  const recipeId = Number(
    db.prepare('INSERT INTO recipes (user_id, title, blurb, minutes, serves, image) VALUES (?, ?, ?, ?, ?, ?)')
      .run(req.user.id, title, blurb, minutes, serves, image).lastInsertRowid
  );

  const insertIngredient = db.prepare('INSERT INTO ingredients (recipe_id, name) VALUES (?, ?)');
  for (const name of new Set(ingredients)) insertIngredient.run(recipeId, name);

  const insertStep = db.prepare('INSERT INTO steps (recipe_id, position, content) VALUES (?, ?, ?)');
  steps.forEach((content, i) => insertStep.run(recipeId, i + 1, content));

  const row = db.prepare('SELECT * FROM recipes WHERE id = ?').get(recipeId);
  const ings = db.prepare('SELECT name FROM ingredients WHERE recipe_id = ?').all(recipeId).map((r) => r.name);
  const sts = db.prepare('SELECT content FROM steps WHERE recipe_id = ? ORDER BY position ASC').all(recipeId).map((r) => r.content);

  res.status(201).json({
    ...toCard(row, new Set()),
    is_featured: !!row.is_featured,
    ingredients: ings,
    steps: sts,
  });
});

// DELETE /api/recipes/:id —— 删除（只能删自己的）
router.delete('/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid recipe id' });

  const row = db.prepare('SELECT user_id FROM recipes WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ error: 'Recipe not found' });
  if (row.user_id !== req.user.id) return res.status(403).json({ error: 'You can only delete your own recipe' });

  db.prepare('DELETE FROM recipes WHERE id = ?').run(id);
  res.status(204).end();
});


module.exports = { router, toCard };