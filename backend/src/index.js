require('dotenv').config();

const express = require('express');
require('./db');
const { router: recipesRouter } = require('./recipes');
const favoritesRouter = require('./favorites');
const auth = require('./auth');
const path = require('path');
const uploadsRouter = require('./uploads');

const cors = require('cors')
const app = express();

app.use(cors());
app.use(express.json());
app.use((req, res, next) => {
  console.log(`${req.method} ${req.originalUrl}`);
  next();
});

app.get('/api/health', (req, res) => {
  res.json({ ok: true });
});

app.use('/api/auth', auth.router);
app.use('/api/recipes', recipesRouter);
app.use('/api/favorites', favoritesRouter);
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));
app.use('/images', express.static(path.join(__dirname, '..', 'public', 'images')));
app.use('/api/uploads', uploadsRouter);

// 没匹配到任何路由
app.use((req, res) => res.status(404).json({ error: 'Not found' }));

// 必须四个参数
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON body' });
  }
  console.error('[error]', err);
  res.status(500).json({ error: 'Internal server error' });
});


const PORT = Number(process.env.PORT) || 3000;
app.listen(PORT, () => {
  console.log(`running: http://localhost:${PORT}`);
});