const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { request, freshApp, loginAs, makeImage, validRecipe, withFields, uploadDir, uploadedFiles } = require('./helpers');

let app;
beforeEach(() => { app = freshApp(); });

// ---------- Listing, search & sorting ----------
test('lists seeded recipes as cards with pagination info', async () => {
  const res = await request(app).get('/api/recipes');
  assert.equal(res.status, 200);
  assert.equal(res.body.total, 12);
  assert.equal(res.body.recipes.length, 12);
  const card = res.body.recipes[0];
  for (const key of ['id', 'title', 'cookTimeMins', 'servings', 'tags', 'author', 'isFavorite', 'favoriteCount']) {
    assert.ok(key in card, `card has ${key}`);
  }
  assert.equal(card.ingredients, undefined, 'cards do not carry full recipe text');
});

test('featured sort puts featured recipes first', async () => {
  const { body } = await request(app).get('/api/recipes?sort=featured');
  const flags = body.recipes.map((r) => r.isFeatured);
  assert.deepEqual(flags.slice(0, 4), [true, true, true, true]);
  assert.ok(!flags.slice(4).includes(true));
});

test('quickest sort is ascending by cook time', async () => {
  const { body } = await request(app).get('/api/recipes?sort=quickest');
  const times = body.recipes.map((r) => r.cookTimeMins);
  assert.deepEqual(times, [...times].sort((a, b) => a - b));
});

test('A–Z sort is alphabetical', async () => {
  const { body } = await request(app).get('/api/recipes?sort=az');
  const titles = body.recipes.map((r) => r.title.toLowerCase());
  assert.deepEqual(titles, [...titles].sort());
});

test('rejects an unknown sort value', async () => {
  const res = await request(app).get('/api/recipes?sort=DROP TABLE');
  assert.equal(res.status, 400);
});

test('search matches titles and ingredients, case-insensitively', async () => {
  const byTitle = await request(app).get('/api/recipes?q=SOUP');
  assert.deepEqual(byTitle.body.recipes.map((r) => r.title).sort(), ['Hot & Sour Soup', 'Lentil & Vegetable Soup']);
  const byIngredient = await request(app).get('/api/recipes?q=coconut milk');
  assert.ok(byIngredient.body.recipes.some((r) => r.title === 'Weeknight Chicken Curry'));
});

test('search treats % and _ literally and is safe from SQL injection', async () => {
  assert.equal((await request(app).get('/api/recipes?q=%25')).body.total, 0);
  const inj = await request(app).get(`/api/recipes?q=${encodeURIComponent("' OR 1=1 --")}`);
  assert.equal(inj.status, 200);
  assert.equal(inj.body.total, 0);
});

test('filters by tag and paginates', async () => {
  const veg = await request(app).get('/api/recipes?tag=2');
  assert.equal(veg.body.total, 10);
  assert.ok(veg.body.recipes.every((r) => r.tags.some((t) => t.id === 2)));
  const page2 = await request(app).get('/api/recipes?limit=5&page=3');
  assert.equal(page2.body.recipes.length, 2);
  assert.equal(page2.body.pages, 3);
});

test('favorites/mine filters require login and return only that user\'s data', async () => {
  assert.equal((await request(app).get('/api/recipes?favorites=1')).status, 401);
  const alice = await loginAs(app, 'alice');
  const favs = await alice.get('/api/recipes?favorites=1');
  assert.equal(favs.body.total, 3);
  assert.ok(favs.body.recipes.every((r) => r.isFavorite));
  const mine = await alice.get('/api/recipes?mine=1');
  assert.ok(mine.body.recipes.every((r) => r.author.username === 'alice'));
});

// ---------- Detail ----------
test('GET /api/recipes/:id returns full content and viewer permissions', async () => {
  const guest = await request(app).get('/api/recipes/1');
  assert.equal(guest.status, 200);
  assert.match(guest.body.recipe.ingredients, /eggs/);
  assert.equal(guest.body.recipe.canEdit, false);
  const alice = await loginAs(app, 'alice');
  const own = await alice.get('/api/recipes/1');
  assert.equal(own.body.recipe.canEdit, true);
  assert.deepEqual(own.body.recipe.inCollections, [1]);
});

test('invalid and missing ids return 400 and 404', async () => {
  assert.equal((await request(app).get('/api/recipes/abc')).status, 400);
  const missing = await request(app).get('/api/recipes/9999');
  assert.equal(missing.status, 404);
  assert.equal(missing.body.error.code, 'NOT_FOUND');
});

// ---------- Create ----------
test('creating a recipe requires login', async () => {
  const res = await withFields(request(app).post('/api/recipes'), validRecipe);
  assert.equal(res.status, 401);
});

test('create validates input server-side', async () => {
  const alice = await loginAs(app, 'alice');
  const res = await withFields(alice.post('/api/recipes'), { ...validRecipe, title: 'x', cookTime: '-5', servings: '2.5', ingredients: '' });
  assert.equal(res.status, 400);
  assert.deepEqual(Object.keys(res.body.error.fields).sort(), ['cookTime', 'ingredients', 'servings', 'title']);
});

test('create rejects tag ids that do not exist', async () => {
  const alice = await loginAs(app, 'alice');
  const res = await withFields(alice.post('/api/recipes'), { ...validRecipe, tagIds: '1,999' });
  assert.equal(res.status, 400);
  assert.ok(res.body.error.fields.tagIds);
});

test('create stores the recipe, details and tags', async () => {
  const alice = await loginAs(app, 'alice');
  const res = await withFields(alice.post('/api/recipes'), validRecipe);
  assert.equal(res.status, 201);
  const r = res.body.recipe;
  assert.equal(r.title, 'Test Noodles');
  assert.equal(r.cookTimeMins, 12);
  assert.deepEqual(r.tags.map((t) => t.id).sort(), [1, 6]);
  assert.equal(r.imageUrl, null);
  assert.equal((await request(app).get(`/api/recipes/${r.id}`)).body.recipe.instructions, 'Boil noodles.\nToss with sauce.');
});

// ---------- Images ----------
test('a large photo is optimised to WebP (full + thumbnail) and served', async () => {
  const alice = await loginAs(app, 'alice');
  const img = await makeImage({ width: 3000, height: 2000 });
  const res = await withFields(alice.post('/api/recipes'), validRecipe).attach('image', img, { filename: 'phone.jpg', contentType: 'image/jpeg' });
  assert.equal(res.status, 201);
  const { imageUrl, thumbUrl } = res.body.recipe;
  assert.match(imageUrl, /^\/uploads\/[a-f0-9]{24}\.webp$/);
  assert.match(thumbUrl, /^\/uploads\/[a-f0-9]{24}-thumb\.webp$/);

  const sharp = require('sharp');
  const full = await sharp(path.join(uploadDir, path.basename(imageUrl))).metadata();
  assert.equal(full.format, 'webp');
  assert.equal(full.width, 1600);
  const thumb = await sharp(path.join(uploadDir, path.basename(thumbUrl))).metadata();
  assert.deepEqual([thumb.width, thumb.height], [640, 480]);

  const served = await request(app).get(imageUrl);
  assert.equal(served.status, 200);
  assert.match(served.headers['content-type'], /image\/webp/);
});

test('rejects files that are not real images even with an image MIME type', async () => {
  const alice = await loginAs(app, 'alice');
  const before = uploadedFiles().length;
  const res = await withFields(alice.post('/api/recipes'), validRecipe)
    .attach('image', Buffer.from('definitely not a jpeg'), { filename: 'evil.jpg', contentType: 'image/jpeg' });
  assert.equal(res.status, 400);
  assert.ok(res.body.error.fields.image);
  assert.equal(uploadedFiles().length, before);
});

test('rejects disallowed MIME types and files over the size limit', async () => {
  const alice = await loginAs(app, 'alice');
  const gif = await withFields(alice.post('/api/recipes'), validRecipe)
    .attach('image', Buffer.from('GIF89a'), { filename: 'a.gif', contentType: 'image/gif' });
  assert.equal(gif.status, 400);
  const big = await withFields(alice.post('/api/recipes'), validRecipe)
    .attach('image', Buffer.alloc(1.2 * 1024 * 1024, 1), { filename: 'big.jpg', contentType: 'image/jpeg' });
  assert.equal(big.status, 400);
  assert.match(big.body.error.message, /too large/);
});

// ---------- Update & delete ----------
test('only the author (or an admin) can update a recipe', async () => {
  const bob = await loginAs(app, 'bob');
  const denied = await withFields(bob.put('/api/recipes/1'), validRecipe); // recipe 1 belongs to alice
  assert.equal(denied.status, 403);

  const alice = await loginAs(app, 'alice');
  const ok = await withFields(alice.put('/api/recipes/1'), { ...validRecipe, title: 'Updated Stir-Fry' });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.recipe.title, 'Updated Stir-Fry');

  const admin = await loginAs(app, 'admin');
  const byAdmin = await withFields(admin.put('/api/recipes/1'), { ...validRecipe, title: 'Admin Edit' });
  assert.equal(byAdmin.status, 200);
});

test('replacing or removing a photo deletes the old files', async () => {
  const alice = await loginAs(app, 'alice');
  const created = await withFields(alice.post('/api/recipes'), validRecipe).attach('image', await makeImage(), { filename: 'a.jpg', contentType: 'image/jpeg' });
  const id = created.body.recipe.id;
  const first = path.basename(created.body.recipe.imageUrl);

  const replaced = await withFields(alice.put(`/api/recipes/${id}`), validRecipe).attach('image', await makeImage({ format: 'png' }), { filename: 'b.png', contentType: 'image/png' });
  assert.equal(replaced.status, 200);
  await new Promise((r) => setTimeout(r, 50));
  assert.ok(!fs.existsSync(path.join(uploadDir, first)), 'old photo removed');

  const removed = await withFields(alice.put(`/api/recipes/${id}`), { ...validRecipe, removeImage: 'true' });
  assert.equal(removed.body.recipe.imageUrl, null);
});

test('overlapping photo edits clean up the previously committed image pair', async (t) => {
  const sharp = require('sharp');
  const alice = await loginAs(app, 'alice');
  const photo = await makeImage();
  const edit = title => withFields(alice.put('/api/recipes/1'), { ...validRecipe, title })
    .attach('image', photo, { filename: 'photo.jpg', contentType: 'image/jpeg' });
  const before = new Set(uploadedFiles());
  const original = sharp.prototype.toFile;
  let markStarted;
  let releaseWrites;
  const started = new Promise(resolve => { markStarted = resolve; });
  const release = new Promise(resolve => { releaseWrites = resolve; });
  let writes = 0;
  t.mock.method(sharp.prototype, 'toFile', function (...args) {
    const output = original.apply(this, args);
    // Hold the first request after it read the recipe and handed both files to Sharp.
    if (++writes > 2) return output;
    if (writes === 2) markStarted();
    return output.then(async result => { await release; return result; });
  });

  const slow = edit('Last photo edit').then(result => result);
  try {
    await started;
    const fast = await edit('First photo edit');
    assert.equal(fast.status, 200);
  } finally {
    releaseWrites();
  }
  const last = await slow;
  assert.equal(last.status, 200);
  const current = (await request(app).get('/api/recipes/1')).body.recipe;
  assert.equal(current.imageUrl, last.body.recipe.imageUrl);
  const expected = [current.imageUrl, current.thumbUrl].map(url => path.basename(url)).sort();
  const newFiles = () => uploadedFiles().filter(name => !before.has(name)).sort();
  for (let attempt = 0; newFiles().length > expected.length && attempt < 20; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  assert.deepEqual(newFiles(), expected);
});

test('deleting a recipe cascades to favorites, tags and collections', async () => {
  const bob = await loginAs(app, 'bob');
  assert.equal((await bob.delete('/api/recipes/1')).status, 403);
  const alice = await loginAs(app, 'alice');
  assert.equal((await alice.delete('/api/recipes/1')).status, 204);
  assert.equal((await request(app).get('/api/recipes/1')).status, 404);
  const { getDb } = require('../server/db');
  const db = getDb();
  assert.equal(db.prepare('SELECT COUNT(*) n FROM favorites WHERE recipe_id = 1').get().n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM recipe_tags WHERE recipe_id = 1').get().n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM collection_recipes WHERE recipe_id = 1').get().n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM recipe_details WHERE recipe_id = 1').get().n, 0);
});

test('only admins can feature recipes', async () => {
  const alice = await loginAs(app, 'alice');
  assert.equal((await alice.patch('/api/recipes/2/featured').send({ isFeatured: true })).status, 403);
  const admin = await loginAs(app, 'admin');
  const res = await admin.patch('/api/recipes/2/featured').send({ isFeatured: true });
  assert.equal(res.status, 200);
  assert.equal(res.body.recipe.isFeatured, true);
});

// ---------- Featured filter & card preview ----------
test('featured=1 returns only featured recipes', async () => {
  const res = await request(app).get('/api/recipes?featured=1');
  assert.equal(res.status, 200);
  assert.equal(res.body.total, 4);
  assert.ok(res.body.recipes.every((r) => r.isFeatured));
});

test('cards carry up to three ingredient lines without group headings', async () => {
  const { body } = await request(app).get('/api/recipes?q=Chicken Curry');
  const preview = body.recipes[0].ingredientsPreview;
  assert.ok(Array.isArray(preview));
  assert.ok(preview.length > 0 && preview.length <= 3);
  assert.ok(preview.every((l) => !l.endsWith(':')), 'headings like "For the base:" are skipped');
  assert.equal(preview[0], '1 onion, finely chopped');
});
