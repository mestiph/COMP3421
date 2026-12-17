const { test: base, expect } = require('@playwright/test');
const { once } = require('node:events');
const test = base.extend({
  baseURL: async ({}, use) => {
    Object.assign(process.env, { NODE_ENV: 'test', DB_PATH: ':memory:', SEED_ON_INIT: 'true' });
    const { resetForTests } = require('../server/db');
    resetForTests();
    const server = require('../server/app').createApp().listen(0, '127.0.0.1');
    await once(server, 'listening');
    try { await use('http://127.0.0.1:' + server.address().port); }
    finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
  }
});
async function capture(page, name, options = { animations: 'disabled' }) {
  // The new view can be interactive while Chrome still paints the old snapshot.
  await page.locator('html.vt-active').waitFor({ state: 'detached' });
  await test.info().attach(name, { body: await page.screenshot(options), contentType: 'image/png' });
}
async function member(page, username = 'bob') {
  const password = username === 'admin' ? 'Admin@2026' : 'Password123';
  const result = await page.request.post('/api/auth/login', { data: { username, password } });
  expect(result.ok()).toBeTruthy();
}
async function submitLogin(page, password = 'Password123') {
  await page.locator('[name=username]').fill('bob');
  await page.locator('[name=password]').fill(password);
  await page.locator('[data-form] button[type=submit]').click();
}
module.exports = { test, expect, capture, member, submitLogin };
