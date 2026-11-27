// Builds the Express application. Kept separate from server.js so the automated
// tests can import the app without opening a network port.
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const config = require('./config');
const { loadUser, requireAuth, requireAdmin } = require('./middleware/auth');
const { apiNotFound, sameOrigin, errorHandler } = require('./middleware/errors');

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
  api.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  api.get('/health', (req, res) => res.json({ ok: true }));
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
  // The client lives in the repository root, the same folder as backend/ and docs/.
  // Those two are not public, so they are blocked before the static handler sees them.
  app.use(['/backend', '/docs'], (req, res) => res.status(404).type('text').send('Not found'));
  app.use(express.static(config.clientDir, { index: false, dotfiles: 'deny', maxAge: config.isProd ? '1h' : 0 }));
  // Any other GET that looks like a page navigation gets index.html; the client router takes over.
  app.get('/{*path}', (req, res, next) => {
    if (path.extname(req.path)) return next(); // missing asset -> real 404
    res.sendFile(path.join(config.clientDir, 'index.html'));
  });

  app.use((req, res) => res.status(404).type('text').send('Not found'));
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
