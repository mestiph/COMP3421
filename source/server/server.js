// Entry point: `npm start`
const config = require('./config');
const { getDb } = require('./db');
const { createApp } = require('./app');
const { secureAdminAccount } = require('./lib/adminGuard');

try {
  // Open (and if needed create + seed) the database before accepting requests.
  secureAdminAccount(getDb());
} catch (err) {
  console.error(`[startup] ${err.message}`);
  process.exit(1);
}

const local = ['127.0.0.1', 'localhost', '::1'].includes(config.host);
const server = createApp().listen(config.port, config.host, () => {
  const url = local ? `http://localhost:${config.port}` : `http://${config.host}:${config.port}`;
  console.log(`DishMark running at ${url} (${config.env})`);
  if (!local && !config.isProd) {
    console.log('[security] Other devices on your network can open this server (HOST is not localhost).');
  }
});

function shutdown() {
  server.close(() => {
    getDb().close();
    process.exit(0);
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
