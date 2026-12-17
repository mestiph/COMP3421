const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { request, freshApp, loginAs } = require('./helpers');

let app;
beforeEach(() => { app = freshApp(); });

// ---------- Roles ----------
test('admin routes reject guests (401) and normal users (403)', async () => {
  assert.equal((await request(app).get('/api/admin/users')).status, 401);
  const alice = await loginAs(app, 'alice');
  assert.equal((await alice.get('/api/admin/users')).status, 403);
  assert.equal((await alice.post('/api/tags').send({ name: 'Spicy' })).status, 403);
});

test('tag CRUD by an admin', async () => {
  const admin = await loginAs(app, 'admin');
  const created = await admin.post('/api/tags').send({ name: 'Spicy' });
  assert.equal(created.status, 201);
  assert.equal((await admin.post('/api/tags').send({ name: 'spicy' })).status, 409);
  assert.equal((await admin.post('/api/tags').send({ name: '<script>' })).status, 400);
  const renamed = await admin.patch(`/api/tags/${created.body.tag.id}`).send({ name: 'Hot & Spicy' });
  assert.equal(renamed.body.tag.name, 'Hot & Spicy');
  assert.equal((await admin.delete(`/api/tags/${created.body.tag.id}`)).status, 204);
  // deleting a used tag detaches it from recipes
  assert.equal((await admin.delete('/api/tags/2')).status, 204);
  const r = await request(app).get('/api/recipes/1');
  assert.ok(!r.body.recipe.tags.some((t) => t.id === 2));
});

test('admin can change roles and delete users, but not themselves', async () => {
  const admin = await loginAs(app, 'admin');
  assert.equal((await admin.patch('/api/admin/users/1').send({ role: 'user' })).status, 409);
  assert.equal((await admin.patch('/api/admin/users/2').send({ role: 'owner' })).status, 400);
  assert.equal((await admin.patch('/api/admin/users/2').send({ role: 'admin' })).status, 200);
  const alice = await loginAs(app, 'alice');
  assert.equal((await alice.get('/api/admin/stats')).status, 200, 'promotion applies immediately');

  assert.equal((await admin.delete('/api/admin/users/1')).status, 409);
  assert.equal((await admin.delete('/api/admin/users/3')).status, 204);
  const left = await request(app).get('/api/recipes');
  assert.ok(left.body.recipes.every((r) => r.author.username !== 'bob'));
});

// ---------- Account ----------
test('update display name and change password', async () => {
  const bob = await loginAs(app, 'bob');
  const named = await bob.patch('/api/account').send({ displayName: 'Robert Lee' });
  assert.equal(named.body.user.displayName, 'Robert Lee');

  const wrong = await bob.put('/api/account/password').send({ currentPassword: 'nope12345', newPassword: 'NewPass456' });
  assert.equal(wrong.status, 400);
  assert.ok(wrong.body.error.fields.currentPassword);

  const ok = await bob.put('/api/account/password').send({ currentPassword: 'Password123', newPassword: 'NewPass456' });
  assert.equal(ok.status, 200);
  assert.equal((await request(app).post('/api/auth/login').send({ username: 'bob', password: 'Password123' })).status, 401);
  assert.equal((await request(app).post('/api/auth/login').send({ username: 'bob', password: 'NewPass456' })).status, 200);
});

test('deleting an account needs the password and removes the user\'s data', async () => {
  const bob = await loginAs(app, 'bob');
  assert.equal((await bob.delete('/api/account').send({ password: 'wrong' })).status, 400);
  assert.equal((await bob.delete('/api/account').send({ password: 'Password123' })).status, 204);
  assert.equal((await bob.get('/api/auth/me')).body.user, null);
  const stats = (await (await loginAs(app, 'admin')).get('/api/admin/stats')).body.stats;
  assert.equal(stats.users, 2);
  assert.equal(stats.recipes, 7);
});

test('the last admin cannot delete their own account', async () => {
  const admin = await loginAs(app, 'admin');
  const res = await admin.delete('/api/account').send({ password: 'Admin@2026' });
  assert.equal(res.status, 409);
});

// ---------- Security & error format ----------
test('cross-site state-changing requests are blocked', async () => {
  const res = await request(app).post('/api/auth/login')
    .set('Origin', 'https://evil.example')
    .send({ username: 'alice', password: 'Password123' });
  assert.equal(res.status, 403);
});

test('malformed JSON and unknown API routes return JSON errors', async () => {
  const bad = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{"username":');
  assert.equal(bad.status, 400);
  assert.equal(bad.body.error.code, 'BAD_JSON');
  const missing = await request(app).get('/api/does-not-exist');
  assert.equal(missing.status, 404);
  assert.equal(missing.body.error.code, 'NOT_FOUND');
});

test('security headers are set and the SPA is served for page routes', async () => {
  const res = await request(app).get('/recipes/1');
  assert.equal(res.status, 200);
  assert.match(res.headers['content-type'], /html/);
  assert.equal(res.headers['cache-control'], 'no-cache');
  const home = await request(app).get('/').expect(200);
  assert.equal(home.text, res.text);
  assert.match(res.headers['content-security-policy'], /default-src 'self'/);
  assert.equal(res.headers['x-content-type-options'], 'nosniff');
  assert.equal((await request(app).get('/js/missing.js')).status, 404);
});

test('HTML in user input is stored as text (escaped on render by the client)', async () => {
  const alice = await loginAs(app, 'alice');
  const res = await alice.post('/api/collections').send({ name: '<img src=x onerror=alert(1)>' });
  assert.equal(res.status, 201);
  assert.equal(res.body.collection.name, '<img src=x onerror=alert(1)>');
});
