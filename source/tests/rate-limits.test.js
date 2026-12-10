// Security checklist item 6: doing something a hundred times.
// Limits are switched off in the other test files; this one turns them on.
process.env.TEST_RATE_LIMITS = '1';

const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { request, freshApp, loginAs } = require('./helpers');
const { resetLimits } = require('../server/middleware/limits');

let app;
beforeEach(() => { app = freshApp(); resetLimits(); });

// Sends `n` requests one after another; returns the number of the first 429 (or null).
async function first429(n, send) {
  for (let i = 1; i <= n; i++) {
    const res = await send(i);
    if (res.status === 429) {
      assert.equal(res.body.error.code, 'TOO_MANY_REQUESTS');
      return i;
    }
  }
  return null;
}

test('6. password guessing: an account locks after 10 wrong passwords, even for the right one', async () => {
  const n = await first429(20, () => request(app).post('/api/auth/login').send({ username: 'admin', password: 'guess-1234' }));
  assert.equal(n, 11);
  const right = await request(app).post('/api/auth/login').send({ username: 'admin', password: 'Admin@2026' });
  assert.equal(right.status, 429);
  // other accounts can still log in
  assert.equal((await request(app).post('/api/auth/login').send({ username: 'alice', password: 'Password123' })).status, 200);
});

test('6. log-in attempts from one address are capped at 30 per 15 minutes', async () => {
  const n = await first429(40, (i) => request(app).post('/api/auth/login').send({ username: `nobody${i}`, password: 'guess-1234' }));
  assert.equal(n, 31);
});

test('6. sign-ups: at most 10 new accounts per hour from one address', async () => {
  const n = await first429(15, (i) => request(app).post('/api/auth/register').send({ username: `spam${i}`, displayName: 'Spam', password: 'Password123' }));
  assert.equal(n, 11);
});

test('6. creating things: 30 new collections in 15 minutes, then refused', async () => {
  const alice = await loginAs(app, 'alice');
  const n = await first429(40, (i) => alice.post('/api/collections').send({ name: `Spam ${i}` }));
  assert.equal(n, 31);
  assert.equal((await alice.get('/api/collections')).body.collections.length, 2 + 30);
});

test('6. changes: 60 per 5 minutes per account (e.g. favorite clicks), other accounts unaffected', async () => {
  const bob = await loginAs(app, 'bob');
  const n = await first429(100, (i) => (i % 2 ? bob.put('/api/favorites/1') : bob.delete('/api/favorites/1')));
  assert.equal(n, 61);
  const alice = await loginAs(app, 'alice');
  assert.equal((await alice.put('/api/favorites/1')).status, 200);
});

test('6. password checks (change password, delete account): 10 per 15 minutes', async () => {
  const alice = await loginAs(app, 'alice');
  const n = await first429(15, () => alice.put('/api/account/password').send({ currentPassword: 'wrong-123', newPassword: 'Another-123' }));
  assert.equal(n, 11);
});

test('6. any API request: 300 per minute from one address', async () => {
  const n = await first429(320, () => request(app).get('/api/tags'));
  assert.equal(n, 301);
  // pages and photos are not API requests, so the site itself still loads
  assert.equal((await request(app).get('/')).status, 200);
});
