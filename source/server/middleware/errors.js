const { HttpError } = require('../lib/errors');
const config = require('../config');

// Unknown /api routes -> 404 JSON (instead of the SPA fallback page).
function apiNotFound(req, res) {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: `No API route for ${req.method} ${req.originalUrl}.` } });
}

// Rejects state-changing requests that come from another site. SameSite=Lax
// cookies already block most cross-site POSTs; this is a second layer.
function sameOrigin(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  if (!origin) return next(); // non-browser clients (curl, tests) send no Origin
  let host;
  try { host = new URL(origin).host; } catch { host = null; }
  if (host !== req.get('host')) {
    return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Cross-site request blocked.' } });
  }
  next();
}

// Final error handler: always responds with { error: { code, message, fields? } }.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) {
    const body = { error: { code: err.code, message: err.message } };
    if (err.fields) body.error.fields = err.fields;
    return res.status(err.status).json(body);
  }
  // Malformed JSON body from express.json()
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { code: 'BAD_JSON', message: 'Request body is not valid JSON.' } });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: { code: 'TOO_LARGE', message: 'Request body is too large.' } });
  }
  // SQLite constraint violations that slipped past validation
  if (err.code && String(err.code).startsWith('SQLITE_CONSTRAINT')) {
    return res.status(409).json({ error: { code: 'CONFLICT', message: 'That change conflicts with existing data.' } });
  }
  // The photo file server refusing a request (missing file, "../" in the path,
  // hidden file): answer with its 4xx status, without logging a stack trace.
  const status = err.status || err.statusCode;
  if (status >= 400 && status < 500) {
    return res.status(status).type('text').send(status === 404 ? 'Not found' : 'Request refused');
  }
  if (!config.isTest) console.error('[error]', err);
  res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Something went wrong on the server. Try again.' } });
}

module.exports = { apiNotFound, sameOrigin, errorHandler };
