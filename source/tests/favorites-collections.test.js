const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { request, freshApp, loginAs } = require('./helpers');

let app;
beforeEach(() => { app = freshApp(); });

// ---------- Favorites ----------
test('favorites require login', async () => {
  assert.equal((await request(app).get('/api/favorites')).status, 401);
  assert.equal((await request(app).put('/api/favorites/1')).status, 401);
});

test('add and remove are idempotent and keep counts right', async () => {
  const bob = await loginAs(app, 'bob');
  const before = (await request(app).get('/api/recipes/2')).body.recipe.favoriteCount;
  const a = await bob.put('/api/favorites/2');
  const b = await bob.put('/api/favorites/2');
  assert.equal(a.body.isFavorite, true);
  assert.equal(b.body.favoriteCount, before + 1);

  const list = await bob.get('/api/favorites');
  assert.equal(list.body.recipes[0].id, 2, 'newest favorite first');

  const r1 = await bob.delete('/api/favorites/2');
  const r2 = await bob.delete('/api/favorites/2');
  assert.equal(r1.body.isFavorite, false);
  assert.equal(r2.body.favoriteCount, before);
});

test('favoriting a missing recipe returns 404', async () => {
  const bob = await loginAs(app, 'bob');
  assert.equal((await bob.put('/api/favorites/9999')).status, 404);
});

// ---------- Collections ----------
test('collections CRUD flow', async () => {
  const bob = await loginAs(app, 'bob');

  const created = await bob.post('/api/collections').send({ name: 'Party food', description: 'For Saturday' });
  assert.equal(created.status, 201);
  const id = created.body.collection.id;

  const added = await bob.put(`/api/collections/${id}/recipes/5`);
  assert.equal(added.body.collection.recipeCount, 1);
  await bob.put(`/api/collections/${id}/recipes/5`); // idempotent
  const detail = await bob.get(`/api/collections/${id}`);
  assert.deepEqual(detail.body.collection.recipes.map((r) => r.id), [5]);

  const renamed = await bob.patch(`/api/collections/${id}`).send({ name: 'Party snacks', description: '' });
  assert.equal(renamed.body.collection.name, 'Party snacks');

  assert.equal((await bob.delete(`/api/collections/${id}/recipes/5`)).status, 200);
  assert.equal((await bob.delete(`/api/collections/${id}/recipes/5`)).status, 404);

  assert.equal((await bob.delete(`/api/collections/${id}`)).status, 204);
  assert.equal((await bob.get(`/api/collections/${id}`)).status, 404);
  assert.equal((await request(app).get('/api/recipes/5')).status, 200, 'recipe itself survives');
});

test('collection names must be unique per user', async () => {
  const alice = await loginAs(app, 'alice');
  const dup = await alice.post('/api/collections').send({ name: 'weeknight DINNERS' });
  assert.equal(dup.status, 409);
  const bob = await loginAs(app, 'bob');
  assert.equal((await bob.post('/api/collections').send({ name: 'Weeknight dinners' })).status, 201);
});

test('other users\' collections are invisible (404, not 403)', async () => {
  const bob = await loginAs(app, 'bob');
  assert.equal((await bob.get('/api/collections/1')).status, 404); // alice's
  assert.equal((await bob.patch('/api/collections/1').send({ name: 'Hijacked' })).status, 404);
  assert.equal((await bob.delete('/api/collections/1')).status, 404);
  const mine = await bob.get('/api/collections');
  assert.ok(mine.body.collections.every((c) => c.id === 3));
});

test('collection input is validated', async () => {
  const bob = await loginAs(app, 'bob');
  const res = await bob.post('/api/collections').send({ name: '', description: 'x'.repeat(301) });
  assert.equal(res.status, 400);
  assert.ok(res.body.error.fields.name);
  assert.ok(res.body.error.fields.description);
});
