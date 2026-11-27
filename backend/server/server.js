// Entry point: `npm start`
const config = require('./config');
const { getDb } = require('./db');
const { createApp } = require('./app');

getDb(); // open (and if needed create + seed) the database before accepting requests

const server = createApp().listen(config.port, () => {
  console.log(`DishMark running at http://localhost:${config.port} (${config.env})`);
});

function shutdown() {
  server.close(() => {
    getDb().close();
    process.exit(0);
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
