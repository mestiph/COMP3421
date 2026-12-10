// /api/collections — private, user-owned folders of recipes (all routes require login).
// A collection that belongs to someone else is reported as 404, not 403, so ids
// can't be probed to discover other users' collections.
const express = require('express');
const { getDb } = require('../db');
const { validate, str, parseId } = require('../lib/validate');
const { notFound, conflict } = require('../lib/errors');
const { CARD_COLUMNS, FROM, toCard } = require('../lib/recipeQueries');
const limits = require('../middleware/limits');

const router = express.Router();

const schema = {
  name: [str({ min: 1, max: 60 }), 'Name'],
  description: [str({ required: false, max: 300 }), 'Description'],
};

const toCollection = (row) => ({
  id: row.collection_id,
  name: row.name,
  description: row.description,
  recipeCount: row.recipe_count,
  covers: row.covers ? JSON.parse(row.covers).filter(Boolean) : [],
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const SELECT = `
  SELECT c.*,
    (SELECT COUNT(*) FROM collection_recipes cr WHERE cr.collection_id = c.collection_id) AS recipe_count,
    (SELECT json_group_array(thumb_url) FROM (
        SELECT r.thumb_url FROM collection_recipes cr JOIN recipes r ON r.recipe_id = cr.recipe_id
        WHERE cr.collection_id = c.collection_id AND r.thumb_url IS NOT NULL
        ORDER BY cr.added_at DESC LIMIT 3)) AS covers
  FROM collections c`;

function loadOwn(req) {
  const id = parseId(req.params.id, 'Collection');
  const row = getDb().prepare(`${SELECT} WHERE c.collection_id = ? AND c.user_id = ?`).get(id, req.user.user_id);
  if (!row) throw notFound('Collection');
  return row;
}

function assertNameFree(userId, name, exceptId = 0) {
  const clash = getDb()
    .prepare('SELECT 1 FROM collections WHERE user_id = ? AND name = ? COLLATE NOCASE AND collection_id <> ?')
    .get(userId, name, exceptId);
  if (clash) throw conflict('You already have a collection with that name.', { name: 'You already have a collection with that name.' });
}

const touch = (id) => getDb()
  .prepare("UPDATE collections SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE collection_id = ?").run(id);

// GET /api/collections
router.get('/', (req, res) => {
  const rows = getDb().prepare(`${SELECT} WHERE c.user_id = ? ORDER BY c.updated_at DESC`).all(req.user.user_id);
  res.json({ collections: rows.map(toCollection) });
});

// POST /api/collections { name, description }
router.post('/', limits.creates, (req, res) => {
  const data = validate(req.body, schema);
  assertNameFree(req.user.user_id, data.name);
  const { lastInsertRowid } = getDb()
    .prepare('INSERT INTO collections (user_id, name, description) VALUES (?, ?, ?)')
    .run(req.user.user_id, data.name, data.description);
  const row = getDb().prepare(`${SELECT} WHERE c.collection_id = ?`).get(lastInsertRowid);
  res.status(201).json({ collection: toCollection(row) });
});

// GET /api/collections/:id — collection with its recipe cards
router.get('/:id', (req, res) => {
  const row = loadOwn(req);
  const recipes = getDb()
    .prepare(`SELECT ${CARD_COLUMNS} ${FROM}
              JOIN collection_recipes cr ON cr.recipe_id = r.recipe_id AND cr.collection_id = @cid
              ORDER BY cr.added_at DESC`)
    .all({ uid: req.user.user_id, cid: row.collection_id })
    .map(toCard);
  res.json({ collection: { ...toCollection(row), recipes } });
});

// PATCH /api/collections/:id { name, description }
router.patch('/:id', (req, res) => {
  const row = loadOwn(req);
  const data = validate(req.body, schema);
  assertNameFree(req.user.user_id, data.name, row.collection_id);
  getDb().prepare(`UPDATE collections SET name = ?, description = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
                   WHERE collection_id = ?`).run(data.name, data.description, row.collection_id);
  res.json({ collection: toCollection(loadOwn(req)) });
});

// DELETE /api/collections/:id — removes the folder only, never the recipes
router.delete('/:id', (req, res) => {
  const row = loadOwn(req);
  getDb().prepare('DELETE FROM collections WHERE collection_id = ?').run(row.collection_id);
  res.status(204).end();
});

// PUT /api/collections/:id/recipes/:recipeId — add a recipe (idempotent)
router.put('/:id/recipes/:recipeId', (req, res) => {
  const row = loadOwn(req);
  const recipeId = parseId(req.params.recipeId, 'Recipe');
  const db = getDb();
  if (!db.prepare('SELECT 1 FROM recipes WHERE recipe_id = ?').get(recipeId)) throw notFound('Recipe');
  const info = db.prepare('INSERT OR IGNORE INTO collection_recipes (collection_id, recipe_id) VALUES (?, ?)').run(row.collection_id, recipeId);
  if (info.changes) touch(row.collection_id);
  res.json({ collection: toCollection(loadOwn(req)) });
});

// DELETE /api/collections/:id/recipes/:recipeId — remove a recipe from the collection
router.delete('/:id/recipes/:recipeId', (req, res) => {
  const row = loadOwn(req);
  const recipeId = parseId(req.params.recipeId, 'Recipe');
  const info = getDb().prepare('DELETE FROM collection_recipes WHERE collection_id = ? AND recipe_id = ?').run(row.collection_id, recipeId);
  if (!info.changes) throw notFound('Recipe in this collection');
  touch(row.collection_id);
  res.json({ collection: toCollection(loadOwn(req)) });
});

module.exports = router;
