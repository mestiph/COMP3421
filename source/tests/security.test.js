// The security checklist from docs/SECURITY.md, one section per item.
// (Item 6, doing something a hundred times, is in rate-limits.test.js.)
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const jwt = require('jsonwebtoken');
const sharp = require('sharp');
const { request, freshApp, loginAs, makeImage, validRecipe, withFields, uploadedFiles } = require('./helpers');
const config = require('../server/config');
const { getDb } = require('../server/db');
const { secureAdminAccount, SAMPLE_ADMIN_PASSWORD } = require('../server/lib/adminGuard');

const ROOT = path.join(__dirname, '..');
const PLACEHOLDER = 'replace-with-a-long-random-string-of-at-least-32-characters';

let app;
beforeEach(() => { app = freshApp(); });

const postRecipe = (agent, fields = {}) => withFields(agent.post('/api/recipes'), { ...validRecipe, ...fields });
const bobsRecipeId = async () => (await (await loginAs(app, 'bob')).get('/api/recipes?mine=1')).body.recipes[0].id;

// ---------------------------------------------------------------- 1. /admin
test('1. /admin: every admin action is refused for guests (401) and normal users (403)', async () => {
  const alice = await loginAs(app, 'alice');
  const actions = [
    ['get', '/api/admin/stats'], ['get', '/api/admin/users'],
    ['patch', '/api/admin/users/3', { role: 'admin' }], ['delete', '/api/admin/users/3'],
    ['post', '/api/tags', { name: 'Hacked' }], ['patch', '/api/tags/1', { name: 'Hacked' }], ['delete', '/api/tags/1'],
    ['patch', '/api/recipes/2/featured', { isFeatured: true }],
  ];
  for (const [method, url, body] of actions) {
    assert.equal((await request(app)[method](url).send(body)).status, 401, `guest ${method} ${url}`);
    assert.equal((await alice[method](url).send(body)).status, 403, `user ${method} ${url}`);
  }
  const admin = await loginAs(app, 'admin');
  const users = (await admin.get('/api/admin/users')).body.users;
  assert.equal(users.find((u) => u.username === 'bob').role, 'user');
  assert.ok((await request(app).get('/api/tags')).body.tags.some((t) => t.id === 1));
});

test('1. /admin: forged, unsigned or edited session cookies are refused', async () => {
  const forged = jwt.sign({ sub: '1' }, PLACEHOLDER, { algorithm: 'HS256', expiresIn: '1d' });
  const unsigned = jwt.sign({ sub: '1' }, null, { algorithm: 'none' });
  const alice = await request(app).post('/api/auth/login').send({ username: 'alice', password: 'Password123' });
  const [head, , sig] = alice.headers['set-cookie'][0].split(';')[0].split('=')[1].split('.');
  const edited = `${head}.${Buffer.from(JSON.stringify({ sub: '1', exp: 9999999999 })).toString('base64url')}.${sig}`;
  for (const token of [forged, unsigned, edited]) {
    const res = await request(app).get('/api/admin/users').set('Cookie', `dishmark_session=${token}`);
    assert.equal(res.status, 401);
  }
});

test('1. /admin: the .env.example placeholder can never become the session secret', () => {
  assert.equal(config.isUsableSecret(PLACEHOLDER), false);
  assert.equal(config.isUsableSecret('change-me-change-me-change-me-change-me'), false);
  assert.equal(config.isUsableSecret('a'.repeat(64)), false); // long but not random
  assert.equal(config.isUsableSecret('short'), false);
  assert.equal(config.isUsableSecret(require('crypto').randomBytes(48).toString('hex')), true);
  const env = { ...process.env, NODE_ENV: 'production', DB_PATH: ':memory:', ADMIN_PASSWORD: '' };
  const withPlaceholder = spawnSync(process.execPath, ['-e', "require('./server/config')"], { cwd: ROOT, env: { ...env, JWT_SECRET: PLACEHOLDER }, encoding: 'utf8' });
  assert.notEqual(withPlaceholder.status, 0, 'production must refuse the placeholder');
  assert.match(withPlaceholder.stderr, /JWT_SECRET/);
  const withReal = spawnSync(process.execPath, ['-e', "require('./server/config')"], { cwd: ROOT, env: { ...env, JWT_SECRET: require('crypto').randomBytes(48).toString('hex') }, encoding: 'utf8' });
  assert.equal(withReal.status, 0, withReal.stderr);
});

test('1. /admin: the published sample admin password is replaced by ADMIN_PASSWORD and refused in production', async () => {
  const saved = { isProd: config.isProd, adminPassword: config.adminPassword };
  try {
    config.isProd = true;
    config.adminPassword = '';
    assert.throws(() => secureAdminAccount(getDb()), /sample password/);
    config.adminPassword = 'weak';
    assert.throws(() => secureAdminAccount(getDb()), /ADMIN_PASSWORD/);
    config.adminPassword = 'Private-kitchen-42';
    secureAdminAccount(getDb());
  } finally {
    Object.assign(config, saved);
  }
  const old = await request(app).post('/api/auth/login').send({ username: 'admin', password: SAMPLE_ADMIN_PASSWORD });
  assert.equal(old.status, 401);
  const fresh = await request(app).post('/api/auth/login').send({ username: 'admin', password: 'Private-kitchen-42' });
  assert.equal(fresh.status, 200);
});

// ---------------------------------------------------------------- 2. changing the id in the URL
test("2. ids: another user's recipes can't be edited or deleted", async () => {
  const id = await bobsRecipeId();
  const alice = await loginAs(app, 'alice');
  assert.equal((await withFields(alice.put(`/api/recipes/${id}`), { ...validRecipe, title: 'Hijacked' })).status, 403);
  assert.equal((await alice.delete(`/api/recipes/${id}`)).status, 403);
  const after = await request(app).get(`/api/recipes/${id}`);
  assert.equal(after.status, 200);
  assert.notEqual(after.body.recipe.title, 'Hijacked');
});

test("2. ids: another user's collections behave as if they don't exist (404)", async () => {
  const bob = await loginAs(app, 'bob');
  const col = (await bob.get('/api/collections')).body.collections[0];
  const alice = await loginAs(app, 'alice');
  const tries = [
    alice.get(`/api/collections/${col.id}`), alice.patch(`/api/collections/${col.id}`).send({ name: 'Mine now' }),
    alice.put(`/api/collections/${col.id}/recipes/1`), alice.delete(`/api/collections/${col.id}/recipes/1`),
    alice.delete(`/api/collections/${col.id}`),
  ];
  for (const res of await Promise.all(tries)) assert.equal(res.status, 404);
  const still = await bob.get(`/api/collections/${col.id}`);
  assert.equal(still.body.collection.name, col.name);
  for (const url of ['/api/favorites', '/api/collections', '/api/account']) {
    assert.equal((await request(app).get(url)).status, 401, url);
  }
});

// ---------------------------------------------------------------- 3. API keys and secrets in the browser
test('3. secrets: nothing the browser downloads contains a secret, and the session cookie is unreadable to scripts', async () => {
  const files = [];
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).forEach((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p); else if (/\.(js|html|css|svg|json)$/.test(e.name)) files.push(p);
  });
  walk(config.clientDir);
  assert.ok(files.length > 10);
  const banned = [config.jwtSecret, PLACEHOLDER, 'JWT_SECRET', 'jwtSecret', 'password_hash', 'ADMIN_PASSWORD', 'PRIVATE KEY'];
  for (const f of files) {
    const text = fs.readFileSync(f, 'utf8');
    for (const word of banned) assert.ok(!text.includes(word), `${path.relative(ROOT, f)} contains ${word.slice(0, 12)}`);
  }
  const login = await request(app).post('/api/auth/login').send({ username: 'admin', password: 'Admin@2026' });
  const cookie = login.headers['set-cookie'][0];
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Lax/i);
  const admin = await loginAs(app, 'admin');
  for (const url of ['/api/auth/me', '/api/account', '/api/admin/users']) {
    const text = (await admin.get(url)).text;
    assert.ok(!/\$2[aby]\$|password/i.test(text), `${url} leaks password data`);
  }
});

// ---------------------------------------------------------------- 4. "editing the price": values the server owns
test('4. tampering: featured flag, author, favorite count and dates sent by the browser are ignored', async () => {
  const alice = await loginAs(app, 'alice');
  const extra = { isFeatured: 'true', is_featured: '1', authorId: '3', author_id: '3', favoriteCount: '999', createdAt: '2000-01-01T00:00:00Z' };
  const created = await postRecipe(alice, extra);
  assert.equal(created.status, 201);
  const r = created.body.recipe;
  assert.equal(r.isFeatured, false);
  assert.equal(r.author.username, 'alice');
  assert.equal(r.favoriteCount, 0);
  assert.ok(!r.createdAt.startsWith('2000'));
  const updated = await withFields(alice.put(`/api/recipes/${r.id}`), { ...validRecipe, ...extra });
  assert.equal(updated.body.recipe.isFeatured, false);
  assert.equal(updated.body.recipe.author.username, 'alice');
  const col = (await alice.post('/api/collections').send({ name: 'Mine', userId: 3, user_id: 3 })).body.collection;
  const bob = await loginAs(app, 'bob');
  assert.equal((await bob.get(`/api/collections/${col.id}`)).status, 404);
});

// ---------------------------------------------------------------- 5. "ordering -1 items": impossible numbers
test('5. numbers: negative, zero, fractional, huge and non-numeric values are refused', async () => {
  const alice = await loginAs(app, 'alice');
  for (const [field, value] of [['cookTime', '-1'], ['cookTime', '0'], ['cookTime', '1.5'], ['cookTime', '1e9'], ['cookTime', 'NaN'],
    ['cookTime', '99999'], ['servings', '-1'], ['servings', '0'], ['servings', '101'], ['tagIds', '-1'], ['tagIds', '1,1.5']]) {
    assert.equal((await postRecipe(alice, { [field]: value })).status, 400, `${field}=${value}`);
  }
  for (const q of ['page=-1', 'page=0', 'page=1.5', 'limit=0', 'limit=1000', 'limit=-5', 'tag=-1', 'tag=abc']) {
    assert.equal((await request(app).get(`/api/recipes?${q}`)).status, 400, q);
  }
  for (const id of ['-1', '0', '1.5', '1e3', '99999999999999999999', 'abc']) {
    assert.equal((await request(app).get(`/api/recipes/${id}`)).status, 400, `/recipes/${id}`);
  }
  assert.equal((await alice.post('/api/collections').send({ name: ['a', 'b'] })).status, 400);
  assert.equal((await alice.post('/api/collections').send({ name: { $gt: '' } })).status, 400);
});

// ---------------------------------------------------------------- 7. making yourself admin at sign-up
test('7. sign-up: role or isAdmin in the request is ignored, and profile edits cannot change the role', async () => {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({
    username: 'mallory', displayName: 'Mallory', password: 'Password123', role: 'admin', isAdmin: true, user_id: 1,
  });
  assert.equal(res.status, 201);
  assert.equal(res.body.user.role, 'user');
  assert.notEqual(res.body.user.id, 1);
  const patched = await agent.patch('/api/account').send({ displayName: 'Mallory', role: 'admin' });
  assert.equal(patched.body.user.role, 'user');
  assert.equal((await agent.get('/api/admin/users')).status, 403);
  const proto = await request(app).post('/api/auth/register').send(JSON.parse('{"username":"trudy","displayName":"T","password":"Password123","__proto__":{"role":"admin"}}'));
  assert.equal(proto.body.user.role, 'user');
});

// ---------------------------------------------------------------- 8. a script in your name
test('8. scripts in names: usernames allow only letters, numbers and _, other text stays plain text, and inline scripts are blocked', async () => {
  for (const username of ['<script>', 'eve"onerror', "o'neil", 'a b', 'x<y']) {
    const res = await request(app).post('/api/auth/register').send({ username, displayName: 'X', password: 'Password123' });
    assert.equal(res.status, 400, username);
  }
  const evil = '<img src=x onerror="alert(1)">Eve';
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({ username: 'eve', displayName: evil, password: 'Password123' });
  assert.equal(res.body.user.displayName, evil); // stored as typed; the page shows it as text
  const page = await request(app).get('/');
  const csp = page.headers['content-security-policy'];
  assert.match(csp, /script-src 'self'/);
  assert.match(csp, /script-src-attr 'none'/);
  assert.match(csp, /object-src 'none'/);
  const me = await agent.get('/api/auth/me');
  assert.match(me.headers['content-type'], /application\/json/);
  assert.equal(me.headers['x-content-type-options'], 'nosniff');
});

// ---------------------------------------------------------------- 9. uploading something that isn't a photo
test('9. uploads: anything that is not a real JPEG, PNG or WebP photo is refused, whatever its name or type', async () => {
  const alice = await loginAs(app, 'alice');
  const before = uploadedFiles().length;
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script><rect width="10" height="10"/></svg>';
  const cases = [
    ['text.jpg', 'image/jpeg', Buffer.from('just some text')],
    ['page.png', 'image/png', Buffer.from('<html><script>alert(1)</script></html>')],
    ['page.html', 'text/html', Buffer.from('<html></html>')],
    ['vector.svg', 'image/svg+xml', Buffer.from(svg)],
    ['vector.png', 'image/png', Buffer.from(svg)],
    ['anim.gif', 'image/gif', Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64')],
    ['doc.jpg', 'image/jpeg', Buffer.from('%PDF-1.4\n%fake pdf')],
    ['tool.exe', 'application/octet-stream', Buffer.from('MZ fake program')],
  ];
  for (const [filename, contentType, bytes] of cases) {
    const res = await postRecipe(alice).attach('image', bytes, { filename, contentType });
    assert.equal(res.status, 400, filename);
  }
  assert.equal(uploadedFiles().length, before, 'nothing was written to the uploads folder');
});

test('9. uploads: a small file that unpacks into a huge image (over 50 megapixels) is refused', async () => {
  const alice = await loginAs(app, 'alice');
  const bomb = await sharp({ create: { width: 7500, height: 7500, channels: 3, background: '#ffffff' } }).png({ compressionLevel: 9 }).toBuffer();
  assert.ok(bomb.length < 1024 * 1024, 'the bomb fits under the 1 MB test upload limit');
  const res = await postRecipe(alice).attach('image', bomb, { filename: 'bomb.png', contentType: 'image/png' });
  assert.equal(res.status, 400);
  assert.match(res.body.error.fields.image, /megapixels/);
});

test('9. uploads: a real photo carrying hidden HTML is re-encoded, so only a clean WebP is stored', async () => {
  const alice = await loginAs(app, 'alice');
  const poly = Buffer.concat([await makeImage({ width: 120, height: 90 }), Buffer.from('<html><script>alert(1)</script></html>')]);
  const res = await postRecipe(alice).attach('image', poly, { filename: 'photo.jpg', contentType: 'image/jpeg' });
  assert.equal(res.status, 201);
  const img = await request(app).get(res.body.recipe.imageUrl).buffer(true).parse((r, cb) => {
    const chunks = []; r.on('data', (c) => chunks.push(c)); r.on('end', () => cb(null, Buffer.concat(chunks)));
  });
  assert.equal(img.headers['content-type'], 'image/webp');
  assert.equal(img.headers['x-content-type-options'], 'nosniff');
  assert.ok(!img.body.includes(Buffer.from('<script>')));
  assert.match(res.body.recipe.imageUrl, /^\/uploads\/[a-f0-9]{24}\.webp$/); // our name, not the uploaded one
});

// ---------------------------------------------------------------- 10. finding .env (in git or on the server)
test('10. .env: secrets and server files are never served, and git ignores them', async () => {
  const probes = ['/.env', '/.env.example', '/source/.env', '/../.env', '/%2e%2e/.env', '/..%2f.env', '/uploads/..%2f.env',
    '/uploads/%2e%2e/%2e%2e/.env', '/uploads/.gitkeep', '/server/config.js', '/package.json', '/data/dishmark.db',
    '/data/.session-secret', '/database/seed.sql', '/.git/config'];
  for (const url of probes) {
    const res = await request(app).get(url);
    assert.ok(res.status < 500, `${url} -> ${res.status}`);
    assert.ok(!/JWT_SECRET|NODE_ENV|password_hash|"dependencies"|SQLite format|INSERT INTO/.test(res.text || ''), `${url} leaked content`);
  }
  for (const file of [path.join(ROOT, '.gitignore'), path.join(ROOT, '..', '.gitignore')]) {
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
    assert.ok(lines.includes('.env'), `${file} ignores .env`);
    assert.ok(lines.some((l) => /^(source\/)?data\/$/.test(l)), `${file} ignores the data folder`);
  }
  const example = fs.readFileSync(path.join(ROOT, '.env.example'), 'utf8');
  const secretLine = example.split(/\r?\n/).find((l) => l.startsWith('JWT_SECRET='));
  assert.equal(config.isUsableSecret(secretLine.slice('JWT_SECRET='.length)), false, '.env.example must not ship a usable secret');
});

// ---------------------------------------------------------------- 11. typing a query into the database
test('11. SQL injection: search, sort, filters, ids and log-in treat input as plain data', async () => {
  const before = (await request(app).get('/api/recipes?limit=1')).body.total;
  const probes = [
    "/api/recipes?q=' OR 1=1 --", "/api/recipes?q=%' UNION SELECT password_hash FROM users --",
    '/api/recipes?sort=az; DROP TABLE users', '/api/recipes?sort=(SELECT password_hash FROM users)',
    '/api/recipes?tag=1 OR 1=1', '/api/recipes/1 OR 1=1', '/api/recipes/1;DELETE FROM recipes',
  ];
  for (const url of probes) {
    const res = await request(app).get(encodeURI(url));
    assert.ok(res.status < 500, `${url} -> ${res.status}`);
    assert.ok(!/\$2[aby]\$/.test(res.text), `${url} leaked a password hash`);
  }
  const q = await request(app).get('/api/recipes').query({ q: "' OR 1=1 --" });
  assert.equal(q.body.total, 0);
  for (const [username, password] of [["admin' --", 'x'], ["admin' OR '1'='1", "' OR '1'='1"], ['admin', "' OR '1'='1"]]) {
    assert.equal((await request(app).post('/api/auth/login').send({ username, password })).status, 401);
  }
  const alice = await loginAs(app, 'alice');
  const named = await alice.post('/api/collections').send({ name: "Robert'); DROP TABLE recipes;--" });
  assert.equal(named.status, 201);
  assert.equal((await request(app).get('/api/recipes?limit=1')).body.total, before);
  assert.equal((await request(app).post('/api/auth/login').send({ username: 'admin', password: 'Admin@2026' })).status, 200);
});
