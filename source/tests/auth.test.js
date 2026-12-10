const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { request, freshApp } = require('./helpers');

let app;
beforeEach(() => { app = freshApp(); });

test('GET /api/auth/me returns user:null for guests (no error status)', async () => {
  const res = await request(app).get('/api/auth/me');
  assert.equal(res.status, 200);
  assert.equal(res.body.user, null);
});

test('register validates every field and reports them together', async () => {
  const res = await request(app).post('/api/auth/register').send({ username: 'a!', displayName: '', password: 'short' });
  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  assert.ok(res.body.error.fields.username);
  assert.ok(res.body.error.fields.displayName);
  assert.ok(res.body.error.fields.password);
});

test('register rejects passwords without a digit', async () => {
  const res = await request(app).post('/api/auth/register').send({ username: 'carol', displayName: 'Carol', password: 'onlyletters' });
  assert.equal(res.status, 400);
  assert.match(res.body.error.fields.password, /letter and a number/);
});

test('register rejects a taken username case-insensitively (409)', async () => {
  const res = await request(app).post('/api/auth/register').send({ username: 'ALICE', displayName: 'Imposter', password: 'Password123' });
  assert.equal(res.status, 409);
  assert.ok(res.body.error.fields.username);
});

test('register creates the account, hashes the password and starts a session', async () => {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({ username: 'carol', displayName: 'Carol Ho', password: 'Password123' });
  assert.equal(res.status, 201);
  assert.equal(res.body.user.username, 'carol');
  assert.equal(res.body.user.role, 'user');
  assert.equal(res.body.user.password_hash, undefined);
  const cookie = res.headers['set-cookie'].join(';');
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Lax/i);

  const me = await agent.get('/api/auth/me');
  assert.equal(me.body.user.displayName, 'Carol Ho');

  const { getDb } = require('../server/db');
  const row = getDb().prepare('SELECT password_hash FROM users WHERE username = ?').get('carol');
  assert.match(row.password_hash, /^\$2[aby]\$10\$/);
});

test('login with a wrong password returns 401 with a generic message', async () => {
  const res = await request(app).post('/api/auth/login').send({ username: 'alice', password: 'wrongpass1' });
  assert.equal(res.status, 401);
  assert.equal(res.body.error.message, 'Username or password is incorrect.');
  const unknown = await request(app).post('/api/auth/login').send({ username: 'nobody', password: 'wrongpass1' });
  assert.equal(unknown.body.error.message, res.body.error.message);
});

test('logout clears the session', async () => {
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ username: 'alice', password: 'Password123' });
  assert.equal((await agent.get('/api/auth/me')).body.user.username, 'alice');
  assert.equal((await agent.post('/api/auth/logout')).status, 204);
  assert.equal((await agent.get('/api/auth/me')).body.user, null);
});

test('a tampered session cookie is ignored', async () => {
  const res = await request(app).get('/api/account').set('Cookie', 'dishmark_session=not.a.valid.jwt');
  assert.equal(res.status, 401);
});
