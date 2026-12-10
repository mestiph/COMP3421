// /api/favorites — the logged-in user's bookmarked recipes (all routes require login)
const express = require('express');
const { getDb } = require('../db');
const { parseId } = require('../lib/validate');
const { notFound } = require('../lib/errors');
const { CARD_COLUMNS, FROM, toCard } = require('../lib/recipeQueries');

const router = express.Router();

// GET /api/favorites — most recently favorited first
router.get('/', (req, res) => {
  const rows = getDb()
    .prepare(`SELECT ${CARD_COLUMNS} ${FROM}
              JOIN favorites fav ON fav.recipe_id = r.recipe_id AND fav.user_id = @uid
              ORDER BY fav.created_at DESC, fav.favorite_id DESC`)
    .all({ uid: req.user.user_id });
  res.json({ recipes: rows.map(toCard) });
});

function countFor(recipeId) {
  return getDb().prepare('SELECT COUNT(*) AS n FROM favorites WHERE recipe_id = ?').get(recipeId).n;
}

// PUT /api/favorites/:recipeId — idempotent "add"
router.put('/:recipeId', (req, res) => {
  const recipeId = parseId(req.params.recipeId, 'Recipe');
  const db = getDb();
  if (!db.prepare('SELECT 1 FROM recipes WHERE recipe_id = ?').get(recipeId)) throw notFound('Recipe');
  db.prepare('INSERT OR IGNORE INTO favorites (user_id, recipe_id) VALUES (?, ?)').run(req.user.user_id, recipeId);
  res.json({ recipeId, isFavorite: true, favoriteCount: countFor(recipeId) });
});

// DELETE /api/favorites/:recipeId — idempotent "remove"
router.delete('/:recipeId', (req, res) => {
  const recipeId = parseId(req.params.recipeId, 'Recipe');
  const db = getDb();
  if (!db.prepare('SELECT 1 FROM recipes WHERE recipe_id = ?').get(recipeId)) throw notFound('Recipe');
  db.prepare('DELETE FROM favorites WHERE user_id = ? AND recipe_id = ?').run(req.user.user_id, recipeId);
  res.json({ recipeId, isFavorite: false, favoriteCount: countFor(recipeId) });
});

module.exports = router;
