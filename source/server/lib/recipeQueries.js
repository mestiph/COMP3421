// Shared SQL + serialisers for recipe cards, used by the recipes, favorites and
// collections routes so every list returns the same card shape.
const { getDb } = require('../db');

// Selected columns for a card. @uid is the viewer's id (0 for guests).
const CARD_COLUMNS = `
  r.recipe_id, r.title, r.cook_time_mins, r.servings, r.image_url, r.thumb_url,
  r.is_featured, r.created_at, r.updated_at, r.author_id,
  u.display_name AS author_name, u.username AS author_username,
  (SELECT COUNT(*) FROM favorites f WHERE f.recipe_id = r.recipe_id) AS favorite_count,
  EXISTS (SELECT 1 FROM favorites f WHERE f.recipe_id = r.recipe_id AND f.user_id = @uid) AS is_favorite,
  (SELECT json_group_array(json_object('id', t.tag_id, 'name', t.name))
     FROM recipe_tags rt JOIN tags t ON t.tag_id = rt.tag_id
    WHERE rt.recipe_id = r.recipe_id) AS tags_json,
  (SELECT substr(d.ingredients_text, 1, 240) FROM recipe_details d
    WHERE d.recipe_id = r.recipe_id) AS ingredients_preview
`;

const FROM = 'FROM recipes r JOIN users u ON u.user_id = r.author_id';

// "For the sauce:" headings and bullet marks are dropped; returns up to 3 lines.
function previewLines(text) {
  if (!text) return [];
  return text.split('\n')
    .map((l) => l.replace(/^\s*[-*•]\s*/, '').trim())
    .filter((l) => l && !l.endsWith(':'))
    .slice(0, 3);
}

function toCard(row) {
  const tags = JSON.parse(row.tags_json || '[]').sort((a, b) => a.name.localeCompare(b.name));
  return {
    id: row.recipe_id,
    title: row.title,
    cookTimeMins: row.cook_time_mins,
    servings: row.servings,
    imageUrl: row.image_url,
    thumbUrl: row.thumb_url,
    isFeatured: !!row.is_featured,
    favoriteCount: row.favorite_count,
    isFavorite: !!row.is_favorite,
    tags,
    // First few ingredient lines, for the card hover preview (full text stays on the detail page)
    ingredientsPreview: previewLines(row.ingredients_preview),
    author: { id: row.author_id, displayName: row.author_name, username: row.author_username },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// Whitelisted ORDER BY clauses — user input never reaches the SQL text.
const SORTS = {
  featured: 'r.is_featured DESC, favorite_count DESC, r.created_at DESC',
  quickest: 'r.cook_time_mins ASC, r.title COLLATE NOCASE ASC',
  az: 'r.title COLLATE NOCASE ASC',
  newest: 'r.created_at DESC, r.recipe_id DESC',
};

// Escape LIKE wildcards so a search for "50%" matches literally.
const likeTerm = (q) => `%${q.replace(/[\\%_]/g, (c) => '\\' + c)}%`;

function listRecipes({ uid = 0, q = '', tagId = null, favoritesOnly = false, mineOnly = false, featuredOnly = false, sort = 'featured', page = 1, limit = 12 }) {
  const db = getDb();
  const where = [];
  const params = { uid };
  if (q) {
    where.push(`(r.title LIKE @q ESCAPE '\\' OR EXISTS (
      SELECT 1 FROM recipe_details d WHERE d.recipe_id = r.recipe_id AND d.ingredients_text LIKE @q ESCAPE '\\'))`);
    params.q = likeTerm(q);
  }
  if (tagId) {
    where.push('EXISTS (SELECT 1 FROM recipe_tags rt WHERE rt.recipe_id = r.recipe_id AND rt.tag_id = @tagId)');
    params.tagId = tagId;
  }
  if (favoritesOnly) where.push('EXISTS (SELECT 1 FROM favorites f WHERE f.recipe_id = r.recipe_id AND f.user_id = @uid)');
  if (mineOnly) where.push('r.author_id = @uid');
  if (featuredOnly) where.push('r.is_featured = 1');
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const total = db.prepare(`SELECT COUNT(*) AS n ${FROM} ${whereSql}`).get(params).n;
  const rows = db
    .prepare(`SELECT ${CARD_COLUMNS} ${FROM} ${whereSql} ORDER BY ${SORTS[sort] || SORTS.featured} LIMIT @limit OFFSET @offset`)
    .all({ ...params, limit, offset: (page - 1) * limit });

  return { recipes: rows.map(toCard), total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) };
}

function getCard(id, uid = 0) {
  const row = getDb().prepare(`SELECT ${CARD_COLUMNS} ${FROM} WHERE r.recipe_id = @id`).get({ id, uid });
  return row ? toCard(row) : null;
}

function getFull(id, uid = 0) {
  const db = getDb();
  const row = db
    .prepare(`SELECT ${CARD_COLUMNS}, r.sidenote, d.ingredients_text, d.instructions_text
              ${FROM} JOIN recipe_details d ON d.recipe_id = r.recipe_id
              WHERE r.recipe_id = @id`)
    .get({ id, uid });
  if (!row) return null;
  return {
    ...toCard(row),
    sidenote: row.sidenote,
    ingredients: row.ingredients_text,
    instructions: row.instructions_text,
  };
}

module.exports = { CARD_COLUMNS, FROM, SORTS, toCard, listRecipes, getCard, getFull };
