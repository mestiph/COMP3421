// /api/tags — anyone can list; only admins create, rename or delete
const express = require('express');
const { getDb } = require('../db');
const { validate, str, parseId } = require('../lib/validate');
const { notFound, conflict } = require('../lib/errors');
const { requireAdmin } = require('../middleware/auth');
const limits = require('../middleware/limits');

const router = express.Router();

const nameRule = [str({
  min: 2, max: 24, pattern: /^[A-Za-z0-9][A-Za-z0-9 &'-]*$/,
  patternMessage: 'Tag names can use letters, numbers, spaces, hyphens, apostrophes and &.',
}), 'Tag name'];

const toTag = (r) => ({ id: r.tag_id, name: r.name, recipeCount: r.recipe_count ?? 0 });
const SELECT = `SELECT t.tag_id, t.name,
  (SELECT COUNT(*) FROM recipe_tags rt WHERE rt.tag_id = t.tag_id) AS recipe_count FROM tags t`;

function assertFree(name, exceptId = 0) {
  if (getDb().prepare('SELECT 1 FROM tags WHERE name = ? AND tag_id <> ?').get(name, exceptId)) {
    throw conflict('A tag with that name already exists.', { name: 'A tag with that name already exists.' });
  }
}

router.get('/', (req, res) => {
  res.json({ tags: getDb().prepare(`${SELECT} ORDER BY t.name COLLATE NOCASE`).all().map(toTag) });
});

router.post('/', requireAdmin, limits.creates, (req, res) => {
  const { name } = validate(req.body, { name: nameRule });
  assertFree(name);
  const { lastInsertRowid } = getDb().prepare('INSERT INTO tags (name) VALUES (?)').run(name);
  res.status(201).json({ tag: toTag(getDb().prepare(`${SELECT} WHERE t.tag_id = ?`).get(lastInsertRowid)) });
});

router.patch('/:id', requireAdmin, (req, res) => {
  const id = parseId(req.params.id, 'Tag');
  const { name } = validate(req.body, { name: nameRule });
  if (!getDb().prepare('SELECT 1 FROM tags WHERE tag_id = ?').get(id)) throw notFound('Tag');
  assertFree(name, id);
  getDb().prepare('UPDATE tags SET name = ? WHERE tag_id = ?').run(name, id);
  res.json({ tag: toTag(getDb().prepare(`${SELECT} WHERE t.tag_id = ?`).get(id)) });
});

router.delete('/:id', requireAdmin, (req, res) => {
  const id = parseId(req.params.id, 'Tag');
  const info = getDb().prepare('DELETE FROM tags WHERE tag_id = ?').run(id); // cascades from recipe_tags
  if (!info.changes) throw notFound('Tag');
  res.status(204).end();
});

module.exports = router;
