const express = require('express');
const db = require('./db');
const { requireAuth } = require('./auth');
const { toCard } = require('./recipes');

const router = express.Router();

// GET /api/favorites —— 我的收藏
router.get('/', requireAuth, (req, res) => {
  const rows = db
    .prepare(
      `SELECT r.* FROM favorites f
       JOIN recipes r ON r.id = f.recipe_id
       WHERE f.user_id = ?
       ORDER BY f.created_at DESC`
    )
    .all(req.user.id);

  const favSet = new Set(rows.map((r) => r.id));
  res.json({ recipes: rows.map((r) => toCard(r, favSet)), total: rows.length });
});

module.exports = router;