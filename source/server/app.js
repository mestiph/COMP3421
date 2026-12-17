// Builds the Express application. Kept separate from server.js so the automated
// tests can import the app without opening a network port.
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const config = require('./config');
const { getDb } = require('./db');
const { loadUser, requireAuth, requireAdmin } = require('./middleware/auth');
const { apiNotFound, sameOrigin, errorHandler } = require('./middleware/errors');
const limits = require('./middleware/limits');

function createApp() {
  const app = express();
  if (config.trustProxy) app.set('trust proxy', 1); // behind Render/Railway proxy

  app.use(helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        'img-src': ["'self'", 'data:', 'blob:'], // blob: for the instant upload preview
        'upgrade-insecure-requests': config.isProd ? [] : null,
      },
    },
  }));

  app.use(express.json({ limit: '50kb' }));
  app.use(cookieParser());

  // ---- API ----
  const api = express.Router();
  api.use(sameOrigin);
  api.use(loadUser);
  api.use(limits.api, limits.writes); // see middleware/limits.js
  api.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  // Health check for the host's monitor: it also touches the database, so a
  // broken or locked file stops the platform sending traffic to this instance.
  api.get('/health', (req, res) => {
    let db = 'ok';
    try {
      getDb().prepare('SELECT 1 AS ok').get();
    } catch {
      db = 'down';
    }
    res.status(db === 'ok' ? 200 : 503).json({ ok: db === 'ok', db });
  });
  api.use('/auth', require('./routes/auth').router);
  api.use('/account', requireAuth, require('./routes/account'));
  api.use('/recipes', require('./routes/recipes'));
  api.use('/favorites', requireAuth, require('./routes/favorites'));
  api.use('/collections', requireAuth, require('./routes/collections'));
  api.use('/tags', require('./routes/tags'));
  api.use('/admin', requireAdmin, require('./routes/admin'));
  api.use(apiNotFound);
  app.use('/api', api);

  // ---- Uploaded photos (file names are random + never reused, so cache hard) ----
  app.use('/uploads', express.static(config.uploadDir, {
    maxAge: '30d', immutable: true, index: false, fallthrough: false,
  }));

  // ---- Client (single-page app) ----
  // index.html is the only file that names every other asset by URL, so it must
  // never be served from a stale cache after a deploy; the assets keep the cache.
  const noCacheForShell = (res, filePath) => {
    if (filePath.endsWith('index.html')) res.setHeader('Cache-Control', 'no-cache');
  };
  app.use(express.static(config.clientDir, {
    index: false,
    maxAge: config.isProd ? '1h' : 0,
    setHeaders: noCacheForShell,
  }));
  // Any other GET that looks like a page navigation gets index.html; the client router takes over.
  app.get('/{*path}', (req, res, next) => {
    if (path.extname(req.path)) return next(); // missing asset -> real 404
    res.set('Cache-Control', 'no-cache');
    // Keep Express's dotfile check scoped to the client directory, even in a hidden workspace.
    res.sendFile('index.html', { root: config.clientDir });
  });

  app.use((req, res) => res.status(404).type('text').send('Not found'));
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
