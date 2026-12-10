// /api/admin — site statistics and user management (all routes require role=admin)
const express = require('express');
const { getDb } = require('../db');
const { validate, oneOf, parseId } = require('../lib/validate');
const { notFound, conflict } = require('../lib/errors');
const { removeFiles } = require('../lib/images');

const router = express.Router();

router.get('/stats', (req, res) => {
  const db = getDb();
  const n = (sql) => db.prepare(sql).get().n;
  res.json({
    stats: {
      users: n('SELECT COUNT(*) AS n FROM users'),
      recipes: n('SELECT COUNT(*) AS n FROM recipes'),
      withPhotos: n('SELECT COUNT(*) AS n FROM recipes WHERE image_url IS NOT NULL'),
      featured: n('SELECT COUNT(*) AS n FROM recipes WHERE is_featured = 1'),
      favorites: n('SELECT COUNT(*) AS n FROM favorites'),
      collections: n('SELECT COUNT(*) AS n FROM collections'),
      tags: n('SELECT COUNT(*) AS n FROM tags'),
    },
  });
});

router.get('/users', (req, res) => {
  const rows = getDb().prepare(`
    SELECT u.user_id, u.username, u.display_name, u.role, u.created_at,
      (SELECT COUNT(*) FROM recipes r WHERE r.author_id = u.user_id) AS recipe_count,
      (SELECT COUNT(*) FROM favorites f WHERE f.user_id = u.user_id) AS favorite_count
    FROM users u ORDER BY u.created_at ASC, u.user_id ASC`).all();
  res.json({
    users: rows.map((u) => ({
      id: u.user_id, username: u.username, displayName: u.display_name, role: u.role,
      createdAt: u.created_at, recipeCount: u.recipe_count, favoriteCount: u.favorite_count,
    })),
  });
});

// PATCH /api/admin/users/:id { role: "user" | "admin" }
router.patch('/users/:id', (req, res) => {
  const id = parseId(req.params.id, 'User');
  const { role } = validate(req.body, { role: [oneOf(['user', 'admin']), 'Role'] });
  if (id === req.user.user_id) throw conflict('You cannot change your own role.');
  const info = getDb().prepare('UPDATE users SET role = ? WHERE user_id = ?').run(role, id);
  if (!info.changes) throw notFound('User');
  res.json({ user: { id, role } });
});

// DELETE /api/admin/users/:id — removes the user, their recipes, favorites and collections
router.delete('/users/:id', (req, res) => {
  const id = parseId(req.params.id, 'User');
  if (id === req.user.user_id) throw conflict('Use the Account page to delete your own account.');
  const db = getDb();
  if (!db.prepare('SELECT 1 FROM users WHERE user_id = ?').get(id)) throw notFound('User');
  const images = db.prepare('SELECT image_url, thumb_url FROM recipes WHERE author_id = ?').all(id);
  db.prepare('DELETE FROM users WHERE user_id = ?').run(id);
  images.forEach((i) => removeFiles(i.image_url, i.thumb_url));
  res.status(204).end();
});

module.exports = router;
