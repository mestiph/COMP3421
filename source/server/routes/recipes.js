// /api/recipes — gallery listing, detail, create, update, delete, feature
const express = require('express');
const { getDb } = require('../db');
const { validate, str, int, bool, oneOf, idList, parseId } = require('../lib/validate');
const { notFound, forbidden, unauthorized, badRequest } = require('../lib/errors');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { recipeImage } = require('../middleware/upload');
const limits = require('../middleware/limits');
const { processUpload, removeFiles } = require('../lib/images');
const { listRecipes, getFull, getCard, SORTS } = require('../lib/recipeQueries');

const router = express.Router();

// GET /api/recipes?q=&sort=featured|quickest|az|newest&tag=&favorites=1&mine=1&featured=1&page=&limit=
router.get('/', (req, res) => {
  const query = validate(req.query, {
    q: [str({ required: false, max: 100 }), 'Search'],
    sort: [oneOf(Object.keys(SORTS), { fallback: 'featured' }), 'Sort'],
    tag: [int({ required: false, min: 1 }), 'Tag'],
    favorites: [bool(), 'Favorites filter'],
    mine: [bool(), 'My recipes filter'],
    featured: [bool(), 'Featured filter'],
    page: [int({ required: false, min: 1, max: 10000 }), 'Page'],
    limit: [int({ required: false, min: 1, max: 48 }), 'Limit'],
  });
  if ((query.favorites || query.mine) && !req.user) {
    throw unauthorized('Log in to see your favorites and recipes.');
  }
  res.json(listRecipes({
    uid: req.user ? req.user.user_id : 0,
    q: query.q,
    tagId: query.tag,
    favoritesOnly: query.favorites,
    mineOnly: query.mine,
    featuredOnly: query.featured,
    sort: query.sort,
    page: query.page || 1,
    limit: query.limit || 12,
  }));
});

// GET /api/recipes/:id — full recipe with ingredients, steps and viewer context
router.get('/:id', (req, res) => {
  const id = parseId(req.params.id, 'Recipe');
  const uid = req.user ? req.user.user_id : 0;
  const recipe = getFull(id, uid);
  if (!recipe) throw notFound('Recipe');
  const canEdit = !!req.user && (req.user.user_id === recipe.author.id || req.user.role === 'admin');
  // Which of the viewer's collections already contain this recipe
  const inCollections = uid
    ? getDb().prepare(`SELECT c.collection_id AS id FROM collections c
                       JOIN collection_recipes cr ON cr.collection_id = c.collection_id
                       WHERE c.user_id = ? AND cr.recipe_id = ?`).all(uid, id).map((r) => r.id)
    : [];
  res.json({ recipe: { ...recipe, canEdit, inCollections } });
});

const recipeSchema = {
  title: [str({ min: 2, max: 100 }), 'Title'],
  cookTime: [int({ min: 1, max: 1440 }), 'Cook time'],
  servings: [int({ min: 1, max: 100 }), 'Servings'],
  sidenote: [str({ required: false, max: 1000, multiline: true }), 'Sidenote'],
  ingredients: [str({ min: 3, max: 5000, multiline: true }), 'Ingredients'],
  instructions: [str({ min: 3, max: 10000, multiline: true }), 'Instructions'],
  tagIds: [idList({ max: 8 }), 'Tags'],
};

function assertTagsExist(db, tagIds) {
  if (!tagIds.length) return;
  const found = db.prepare(`SELECT COUNT(*) AS n FROM tags WHERE tag_id IN (${tagIds.map(() => '?').join(',')})`).get(...tagIds).n;
  if (found !== tagIds.length) throw badRequest('One or more tags no longer exist.', { tagIds: 'One or more tags no longer exist. Reload and try again.' });
}

function setTags(db, recipeId, tagIds) {
  db.prepare('DELETE FROM recipe_tags WHERE recipe_id = ?').run(recipeId);
  const ins = db.prepare('INSERT INTO recipe_tags (recipe_id, tag_id) VALUES (?, ?)');
  for (const t of tagIds) ins.run(recipeId, t);
}

function commitRecipe(db, images, write) {
  try {
    return db.transaction(write).immediate();
  } catch (err) {
    if (images) removeFiles(images.imageUrl, images.thumbUrl);
    throw err;
  }
}

// POST /api/recipes (multipart/form-data, optional "image" file)
router.post('/', requireAuth, limits.creates, recipeImage, async (req, res) => {
  const data = validate(req.body, recipeSchema);
  const db = getDb();
  assertTagsExist(db, data.tagIds);

  const images = req.file ? await processUpload(req.file.buffer) : null;
  const recipeId = commitRecipe(db, images, () => {
    const { lastInsertRowid } = db.prepare(`INSERT INTO recipes (author_id, title, cook_time_mins, servings, sidenote, image_url, thumb_url)
                                           VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run(req.user.user_id, data.title, data.cookTime, data.servings, data.sidenote,
        images?.imageUrl ?? null, images?.thumbUrl ?? null);
    db.prepare('INSERT INTO recipe_details (recipe_id, ingredients_text, instructions_text) VALUES (?, ?, ?)')
      .run(lastInsertRowid, data.ingredients, data.instructions);
    setTags(db, lastInsertRowid, data.tagIds);
    return lastInsertRowid;
  });
  res.status(201).json({ recipe: getFull(Number(recipeId), req.user.user_id) });
});

function loadOwned(req) {
  const id = parseId(req.params.id, 'Recipe');
  const row = getDb().prepare('SELECT recipe_id, author_id, image_url, thumb_url FROM recipes WHERE recipe_id = ?').get(id);
  if (!row) throw notFound('Recipe');
  if (row.author_id !== req.user.user_id && req.user.role !== 'admin') {
    throw forbidden('You can only change recipes you created.');
  }
  return row;
}

// PUT /api/recipes/:id (multipart/form-data). Send removeImage=true to clear the photo.
router.put('/:id', requireAuth, recipeImage, async (req, res) => {
  const { recipe_id: id } = loadOwned(req);
  const data = validate(req.body, { ...recipeSchema, removeImage: [bool(), 'Remove image'] });
  const db = getDb();
  assertTagsExist(db, data.tagIds);

  const images = req.file ? await processUpload(req.file.buffer) : null;
  const replacesPhoto = Boolean(images || data.removeImage);
  const previous = commitRecipe(db, images, () => {
    // Another update may have changed the photo while Sharp was running.
    const current = loadOwned(req);
    const imageUrl = replacesPhoto ? images?.imageUrl ?? null : current.image_url;
    const thumbUrl = replacesPhoto ? images?.thumbUrl ?? null : current.thumb_url;
    db.prepare(`UPDATE recipes SET title = ?, cook_time_mins = ?, servings = ?, sidenote = ?,
                  image_url = ?, thumb_url = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
                WHERE recipe_id = ?`)
      .run(data.title, data.cookTime, data.servings, data.sidenote, imageUrl, thumbUrl, id);
    db.prepare('UPDATE recipe_details SET ingredients_text = ?, instructions_text = ? WHERE recipe_id = ?')
      .run(data.ingredients, data.instructions, id);
    setTags(db, id, data.tagIds);
    return current;
  });
  if (replacesPhoto) {
    removeFiles(previous.image_url, previous.thumb_url);
  }
  res.json({ recipe: getFull(id, req.user.user_id) });
});

// DELETE /api/recipes/:id
router.delete('/:id', requireAuth, (req, res) => {
  const existing = loadOwned(req);
  getDb().prepare('DELETE FROM recipes WHERE recipe_id = ?').run(existing.recipe_id); // cascades to details, tags, favorites, collections
  removeFiles(existing.image_url, existing.thumb_url);
  res.status(204).end();
});

// PATCH /api/recipes/:id/featured { isFeatured } — admin only
router.patch('/:id/featured', requireAdmin, (req, res) => {
  const id = parseId(req.params.id, 'Recipe');
  const { isFeatured } = validate(req.body, { isFeatured: [bool({ required: true }), 'Featured'] });
  const info = getDb().prepare('UPDATE recipes SET is_featured = ? WHERE recipe_id = ?').run(isFeatured ? 1 : 0, id);
  if (!info.changes) throw notFound('Recipe');
  res.json({ recipe: getCard(id, req.user.user_id) });
});

module.exports = router;
