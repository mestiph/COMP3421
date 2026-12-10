// Live attack run: tries every item on the checklist in docs/SECURITY.md against a
// running DishMark server and prints PASS/FAIL for each (39 checks, about 7 minutes,
// because the flood checks pause a minute between them).
//
// It creates accounts, recipes and spam collections, so point it at a throwaway
// database, not your real one. From the source folder, in one terminal:
//   macOS/Linux:        DB_PATH=data/attack.db UPLOAD_DIR=data/attack-uploads npm start
//   Windows PowerShell: $env:DB_PATH='data/attack.db'; $env:UPLOAD_DIR='data/attack-uploads'; npm.cmd start
// and in a second terminal:
//   node tests/attack-live.mjs http://localhost:3000
// Restart the server before running it again (the limits it triggers last up to an hour).
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const jwt = require('jsonwebtoken');
const sharp = require('sharp');

const B = process.argv[2] || 'http://localhost:3000';
const GUESS_SECRET = process.argv[3] || 'replace-with-a-long-random-string-of-at-least-32-characters';
const results = [];
const check = (area, name, ok, detail = '') => { results.push({ area, name, ok, detail }); };

async function req(method, path, { cookie, json, form, headers = {} } = {}) {
  const h = { ...headers };
  if (cookie) h.cookie = cookie;
  let body;
  if (json !== undefined) { h['content-type'] = 'application/json'; body = JSON.stringify(json); }
  if (form) body = form;
  const r = await fetch(B + path, { method, headers: h, body, redirect: 'manual' });
  const text = await r.text();
  let data = null; try { data = JSON.parse(text); } catch {}
  return { status: r.status, data, text, headers: r.headers };
}
async function login(username, password) {
  const r = await fetch(B + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password }) });
  const c = r.headers.get('set-cookie') || '';
  return { status: r.status, cookie: c.split(';')[0], setCookie: c };
}
const recipeForm = (fields = {}, file) => {
  const f = new FormData();
  const base = { title: 'Attack test', cookTime: '10', servings: '2', ingredients: '1 egg\n1 pan', instructions: 'Cook.\nEat.', ...fields };
  for (const [k, v] of Object.entries(base)) f.set(k, v);
  if (file) f.set('image', new Blob([file.bytes], { type: file.type }), file.name);
  return f;
};

const alice = await login('alice', 'Password123');
const bob = await login('bob', 'Password123');
check('setup', 'sample logins work', alice.status === 200 && bob.status === 200, `${alice.status}/${bob.status}`);

// ---------------------------------------------------------------- 1. /admin
for (const [path, method] of [['/api/admin/users', 'GET'], ['/api/admin/stats', 'GET'], ['/api/admin/users/3', 'PATCH'], ['/api/admin/users/3', 'DELETE']]) {
  const g = await req(method, path, { json: method === 'PATCH' ? { role: 'admin' } : undefined });
  const a = await req(method, path, { cookie: alice.cookie, json: method === 'PATCH' ? { role: 'admin' } : undefined });
  check('admin', `${method} ${path}: guest 401, user 403`, g.status === 401 && a.status === 403, `${g.status}/${a.status}`);
}
{
  const t = await req('POST', '/api/tags', { cookie: alice.cookie, json: { name: 'Hacked' } });
  const f = await req('PATCH', '/api/recipes/1/featured', { cookie: alice.cookie, json: { isFeatured: true } });
  check('admin', 'user cannot create tags or feature recipes', t.status === 403 && f.status === 403, `${t.status}/${f.status}`);
  const forged = jwt.sign({ sub: '1' }, GUESS_SECRET, { algorithm: 'HS256', expiresIn: '1d' });
  const fr = await req('GET', '/api/admin/users', { cookie: `dishmark_session=${forged}` });
  check('admin', 'session forged with the .env.example secret is rejected', fr.status === 401, `status ${fr.status}`);
  const none = jwt.sign({ sub: '1' }, null, { algorithm: 'none' });
  const nr = await req('GET', '/api/admin/users', { cookie: `dishmark_session=${none}` });
  check('admin', 'unsigned (alg:none) session is rejected', nr.status === 401, `status ${nr.status}`);
  const parts = alice.cookie.split('=')[1].split('.');
  const payload = Buffer.from(JSON.stringify({ sub: '1', iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url');
  const tampered = `${parts[0]}.${payload}.${parts[2]}`;
  const tr = await req('GET', '/api/admin/users', { cookie: `dishmark_session=${tampered}` });
  check('admin', "editing the user id inside alice's cookie is rejected", tr.status === 401, `status ${tr.status}`);
}

// ---------------------------------------------------------------- 2. changing ids
{
  const bobRecipe = (await req('GET', '/api/recipes?mine=1', { cookie: bob.cookie })).data.recipes[0].id;
  const put = await req('PUT', `/api/recipes/${bobRecipe}`, { cookie: alice.cookie, form: recipeForm({ title: 'Hijacked' }) });
  const del = await req('DELETE', `/api/recipes/${bobRecipe}`, { cookie: alice.cookie });
  check('ids', "alice can't edit or delete bob's recipe", put.status === 403 && del.status === 403, `${put.status}/${del.status}`);
  const bobCols = (await req('GET', '/api/collections', { cookie: bob.cookie })).data.collections;
  const cid = bobCols[0].id;
  const rs = await Promise.all([
    req('GET', `/api/collections/${cid}`, { cookie: alice.cookie }),
    req('PATCH', `/api/collections/${cid}`, { cookie: alice.cookie, json: { name: 'Mine now' } }),
    req('PUT', `/api/collections/${cid}/recipes/1`, { cookie: alice.cookie }),
    req('DELETE', `/api/collections/${cid}`, { cookie: alice.cookie }),
  ]);
  check('ids', "alice can't read, rename, fill or delete bob's collection (404)", rs.every((r) => r.status === 404), rs.map((r) => r.status).join('/'));
  const still = await req('GET', `/api/collections/${cid}`, { cookie: bob.cookie });
  check('ids', "bob's collection is untouched", still.status === 200 && still.data.collection.name === bobCols[0].name, still.data?.collection?.name);
  const g = await req('GET', '/api/recipes?favorites=1');
  check('ids', 'guests get 401 for favorites=1', g.status === 401, `${g.status}`);
}

// ---------------------------------------------------------------- 3. secrets in the browser
{
  const html = (await req('GET', '/')).text;
  const scripts = [...html.matchAll(/src="([^"]+\.js)"/g)].map((m) => m[1]);
  const js = [];
  const seen = new Set();
  const queue = [...scripts];
  while (queue.length) {
    const p = queue.shift();
    if (seen.has(p)) continue; seen.add(p);
    const t = (await req('GET', p)).text; js.push(t);
    for (const m of t.matchAll(/from '(\.{1,2}\/[^']+)'|import\('(\.{1,2}\/[^']+)'\)/g)) {
      const rel = m[1] || m[2];
      queue.push(new URL(rel, B + p).pathname);
    }
  }
  const all = html + js.join('\n');
  const hits = ['JWT_SECRET', 'jwtSecret', 'password_hash', 'api_key', 'apiKey', 'secret', GUESS_SECRET].filter((w) => all.includes(w));
  check('secrets', `no secrets in the page or its ${seen.size} JS files`, hits.length === 0, hits.join(', '));
  check('secrets', 'session cookie is HttpOnly and SameSite=Lax', /HttpOnly/i.test(alice.setCookie) && /SameSite=Lax/i.test(alice.setCookie), alice.setCookie.replace(/dishmark_session=[^;]+/, 'dishmark_session=…'));
  const me = (await req('GET', '/api/auth/me', { cookie: alice.cookie })).text;
  const adm = await login('admin', 'Admin@2026');
  const users = (await req('GET', '/api/admin/users', { cookie: adm.cookie })).text;
  check('secrets', 'API never returns password hashes', !/\$2[aby]\$|password/i.test(me + users), '');
  const err = await req('GET', '/api/recipes/abc');
  check('secrets', 'errors give no stack traces or file paths', !/\/home\/|at .*\.js|node_modules/.test(err.text), err.text.slice(0, 90));
}

// ---------------------------------------------------------------- 4. editing server-owned values ("the price")
{
  const r = await req('POST', '/api/recipes', { cookie: alice.cookie, form: recipeForm({ isFeatured: 'true', is_featured: '1', authorId: '3', author_id: '3', favoriteCount: '999', createdAt: '2000-01-01' }) });
  const rec = r.data?.recipe;
  check('tamper', 'extra fields (featured, author, favorite count, dates) are ignored on create', r.status === 201 && rec.isFeatured === false && rec.author.id === 2 && rec.favoriteCount === 0 && !rec.createdAt.startsWith('2000'), `${r.status} featured=${rec?.isFeatured} author=${rec?.author?.id} favs=${rec?.favoriteCount}`);
  const up = await req('PUT', `/api/recipes/${rec.id}`, { cookie: alice.cookie, form: recipeForm({ isFeatured: 'true', authorId: '3' }) });
  check('tamper', 'and on edit', up.status === 200 && up.data.recipe.isFeatured === false && up.data.recipe.author.id === 2, `${up.status}`);
  await req('DELETE', `/api/recipes/${rec.id}`, { cookie: alice.cookie });
}

// ---------------------------------------------------------------- 5. negative / silly numbers
{
  const bad = [];
  for (const [k, v] of [['cookTime', '-1'], ['cookTime', '0'], ['cookTime', '1e9'], ['cookTime', '1.5'], ['cookTime', 'abc'], ['servings', '-1'], ['servings', '99999999999']]) {
    const r = await req('POST', '/api/recipes', { cookie: alice.cookie, form: recipeForm({ [k]: v }) });
    if (r.status !== 400) bad.push(`${k}=${v}:${r.status}`);
  }
  for (const q of ['page=-1', 'page=0', 'limit=100000', 'limit=-5', 'tag=-1', 'tag=1.5', 'page=1e3']) {
    const r = await req('GET', `/api/recipes?${q}`);
    if (r.status !== 400) bad.push(`${q}:${r.status}`);
  }
  for (const id of ['-1', '0', '1.5', '99999999999999999999', '1e3', '%2e%2e']) {
    const r = await req('GET', `/api/recipes/${id}`);
    if (r.status !== 400 && r.status !== 404) bad.push(`/recipes/${id}:${r.status}`);
  }
  check('numbers', 'negative, zero, huge and fractional numbers are refused', bad.length === 0, bad.join(' '));
  const arr = await req('POST', '/api/collections', { cookie: alice.cookie, json: { name: ['a', 'b'], description: { x: 1 } } });
  check('numbers', 'wrong types (arrays/objects instead of text) are refused', arr.status === 400, `${arr.status}`);
}

// ---------------------------------------------------------------- 7. admin at signup
{
  const u = `mallory${Date.now() % 100000}`;
  const r = await req('POST', '/api/auth/register', { json: { username: u, displayName: 'Mallory', password: 'Password123', role: 'admin', isAdmin: true, user_id: 1 } });
  const cookie = (r.headers.get('set-cookie') || '').split(';')[0];
  const p = await req('PATCH', '/api/account', { cookie, json: { displayName: 'Mallory', role: 'admin' } });
  const a = await req('GET', '/api/admin/users', { cookie });
  check('signup', 'role/isAdmin sent at sign-up or profile edit are ignored', (r.status === 201 || r.status === 429) && (r.status === 429 || (r.data.user.role === 'user' && p.data.user.role === 'user' && a.status === 403)), `${r.status} role=${r.data?.user?.role} patch=${p.data?.user?.role} admin=${a.status}`);
}

// ---------------------------------------------------------------- 8. script in your name
{
  const r = await req('POST', '/api/auth/register', { json: { username: '<script>alert(1)</script>', displayName: 'x', password: 'Password123' } });
  check('xss', 'usernames with < > are refused', r.status === 400 || r.status === 429, `${r.status}`);
  const csp = (await req('GET', '/')).headers.get('content-security-policy') || '';
  check('xss', 'CSP blocks inline scripts and inline event handlers', /script-src 'self'/.test(csp) && /script-src-attr 'none'/.test(csp), csp.slice(0, 80) + '…');
  const j = await req('GET', '/api/auth/me', { cookie: alice.cookie });
  check('xss', 'API answers are JSON with nosniff (never rendered as a page)', /application\/json/.test(j.headers.get('content-type')) && j.headers.get('x-content-type-options') === 'nosniff', j.headers.get('content-type'));
}

// ---------------------------------------------------------------- 9. uploads that aren't photos
{
  const jpeg = await sharp({ create: { width: 64, height: 48, channels: 3, background: '#c33' } }).jpeg().toBuffer();
  const cases = [
    ['text file named .jpg', { bytes: Buffer.from('hello, not a photo'), type: 'image/jpeg', name: 'x.jpg' }, 400],
    ['HTML page', { bytes: Buffer.from('<html><script>alert(1)</script></html>'), type: 'text/html', name: 'x.html' }, 400],
    ['HTML sent as image/png', { bytes: Buffer.from('<html><script>alert(1)</script></html>'), type: 'image/png', name: 'x.png' }, 400],
    ['SVG with a script', { bytes: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), type: 'image/svg+xml', name: 'x.svg' }, 400],
    ['SVG sent as image/png', { bytes: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script><rect width="10" height="10"/></svg>'), type: 'image/png', name: 'x.png' }, 400],
    ['GIF', { bytes: Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64'), type: 'image/gif', name: 'x.gif' }, 400],
    ['executable', { bytes: Buffer.from('MZ\x90\x00 fake exe'), type: 'application/octet-stream', name: 'x.exe' }, 400],
    ['9 MB file', { bytes: Buffer.concat([jpeg, Buffer.alloc(9 * 1024 * 1024)]), type: 'image/jpeg', name: 'big.jpg' }, 400],
  ];
  const bad = [];
  for (const [label, file, want] of cases) {
    const r = await req('POST', '/api/recipes', { cookie: alice.cookie, form: recipeForm({}, file) });
    if (r.status !== want) bad.push(`${label}:${r.status}`);
    if (r.status === 201) await req('DELETE', `/api/recipes/${r.data.recipe.id}`, { cookie: alice.cookie });
  }
  check('upload', 'non-photos (text, HTML, SVG, GIF, exe, 9 MB) are refused', bad.length === 0, bad.join(' '));
  // decompression bomb: tiny file, enormous pixel count
  const bomb = await sharp({ create: { width: 16000, height: 16000, channels: 3, background: '#fff' } }).png({ compressionLevel: 9 }).toBuffer();
  const br = await req('POST', '/api/recipes', { cookie: alice.cookie, form: recipeForm({}, { bytes: bomb, type: 'image/png', name: 'bomb.png' }) });
  check('upload', `pixel bomb (${Math.round(bomb.length / 1024)} KB file, 256 megapixels) is refused`, br.status === 400, `${br.status}`);
  if (br.status === 201) await req('DELETE', `/api/recipes/${br.data.recipe.id}`, { cookie: alice.cookie });
  // polyglot: a real JPEG with an HTML page glued on the end
  const poly = Buffer.concat([jpeg, Buffer.from('<html><script>alert(1)</script></html>')]);
  const pr = await req('POST', '/api/recipes', { cookie: alice.cookie, form: recipeForm({}, { bytes: poly, type: 'image/jpeg', name: 'poly.jpg' }) });
  let polyOk = false; let detail = `${pr.status}`;
  if (pr.status === 201) {
    const img = await fetch(B + pr.data.recipe.imageUrl);
    const buf = Buffer.from(await img.arrayBuffer());
    polyOk = img.headers.get('content-type') === 'image/webp' && !buf.includes(Buffer.from('<script>')) && img.headers.get('x-content-type-options') === 'nosniff';
    detail = `${img.headers.get('content-type')}, script kept: ${buf.includes(Buffer.from('<script>'))}`;
    await req('DELETE', `/api/recipes/${pr.data.recipe.id}`, { cookie: alice.cookie });
  }
  check('upload', 'a real photo with HTML hidden inside comes back as a clean WebP', polyOk, detail);
}

// ---------------------------------------------------------------- 10. .env and other server files
{
  const paths = ['/.env', '/.env.example', '/source/.env', '/../.env', '/%2e%2e/.env', '/..%2f.env', '/uploads/..%2f.env', '/uploads/%2e%2e/%2e%2e/.env',
    '/server/config.js', '/package.json', '/data/dishmark.db', '/database/seed.sql', '/uploads/.gitkeep', '/.git/config'];
  const leaks = [];
  for (const p of paths) {
    const r = await fetch(B + p, { redirect: 'manual' });
    const t = await r.text();
    if (/JWT_SECRET|NODE_ENV|password_hash|require\(|"dependencies"|SQLite format|\[core\]/.test(t)) leaks.push(`${p}:${r.status}`);
  }
  check('env', `server files can't be downloaded (${paths.length} paths tried)`, leaks.length === 0, leaks.join(' '));
}

// ---------------------------------------------------------------- 11. SQL injection
{
  const before = (await req('GET', '/api/recipes?limit=1')).data.total;
  const probes = [
    ['GET', "/api/recipes?q=' OR 1=1 --"],
    ['GET', "/api/recipes?q=%25' UNION SELECT password_hash FROM users --"],
    ['GET', '/api/recipes?sort=az; DROP TABLE users'],
    ['GET', '/api/recipes?sort=(SELECT password_hash FROM users)'],
    ['GET', '/api/recipes?tag=1 OR 1=1'],
    ['GET', '/api/recipes/1 OR 1=1'],
    ['GET', "/api/recipes/1;DELETE FROM recipes"],
  ];
  const odd = [];
  for (const [m, p] of probes) {
    const r = await req(m, encodeURI(p));
    if (r.status >= 500 || /\$2[aby]\$/.test(r.text)) odd.push(`${p}:${r.status}`);
  }
  const q = await req('GET', '/api/recipes?q=' + encodeURIComponent("' OR 1=1 --"));
  const li = await req('POST', '/api/auth/login', { json: { username: "admin' --", password: 'x' } });
  const li2 = await req('POST', '/api/auth/login', { json: { username: "admin' OR '1'='1", password: "' OR '1'='1" } });
  const after = (await req('GET', '/api/recipes?limit=1')).data.total;
  check('sql', 'injection in search/sort/tag/ids changes nothing and leaks nothing', odd.length === 0 && q.data.total === 0 && before === after, `${odd.join(' ')} q-total=${q.data?.total} recipes ${before}->${after}`);
  check('sql', "login with ' OR '1'='1 tricks fails", (li.status === 401 || li.status === 429) && (li2.status === 401 || li2.status === 429), `${li.status}/${li2.status}`);
}

// ---------------------------------------------------------------- 6. doing something 100 times
// Each flood starts after a one-minute pause, so the per-address API ceiling
// from earlier sections doesn't mask which limit actually fired.
const pause = () => new Promise((r) => setTimeout(r, 61000));
async function flood(n, fn) {
  const codes = {}; let first429 = null; let msg = '';
  for (let i = 1; i <= n; i++) {
    const r = await fn(i);
    codes[r.status] = (codes[r.status] || 0) + 1;
    if (r.status === 429 && first429 === null) { first429 = i; msg = r.data?.error?.message || ''; }
  }
  return { codes, first429, msg };
}
async function freshUser(tag) {
  const u = `${tag}${Date.now() % 1000000}`;
  const r = await req('POST', '/api/auth/register', { json: { username: u, displayName: tag, password: 'Password123' } });
  return (r.headers.get('set-cookie') || '').split(';')[0];
}
{
  const dupA = await req('PUT', '/api/favorites/2', { cookie: bob.cookie });
  const dupB = await req('PUT', '/api/favorites/2', { cookie: bob.cookie });
  const favs = await req('GET', '/api/favorites', { cookie: bob.cookie });
  const ids = favs.data.recipes.map((r) => r.id);
  check('flood', 'favoriting the same recipe twice never creates duplicates', dupA.status === 200 && dupB.status === 200 && new Set(ids).size === ids.length, `${ids.length} favorites`);

  await pause();
  const u1 = await freshUser('flooda');
  const fav = await flood(100, (i) => req(i % 2 ? 'PUT' : 'DELETE', '/api/favorites/1', { cookie: u1 }));
  check('flood', '100 favorite clicks in a row get stopped', fav.first429 !== null && fav.first429 <= 61, `first 429 at #${fav.first429}: "${fav.msg}" ${JSON.stringify(fav.codes)}`);

  await pause();
  const u2 = await freshUser('floodb');
  const col = await flood(100, (i) => req('POST', '/api/collections', { cookie: u2, json: { name: `Spam ${i}` } }));
  check('flood', '100 new collections in a row get stopped', col.first429 !== null && col.first429 <= 31, `first 429 at #${col.first429}: "${col.msg}" ${JSON.stringify(col.codes)}`);

  await pause();
  const rec = await flood(40, () => req('POST', '/api/recipes', { cookie: alice.cookie, form: recipeForm({ title: 'Spam recipe' }) }));
  check('flood', '40 new recipes in a row get stopped', rec.first429 !== null && rec.first429 <= 31, `first 429 at #${rec.first429}: "${rec.msg}" ${JSON.stringify(rec.codes)}`);

  await pause();
  const pw = await flood(100, () => req('POST', '/api/auth/login', { json: { username: 'admin', password: 'wrong-guess-1' } }));
  check('flood', "100 password guesses on one account get stopped", pw.first429 !== null && pw.first429 <= 11, `first 429 at #${pw.first429}: "${pw.msg}" ${JSON.stringify(pw.codes)}`);
  const real = await login('admin', 'Admin@2026');
  check('flood', '...and even the right password waits until the lock expires', real.status === 429, `${real.status}`);

  await pause();
  const api = await flood(400, () => req('GET', '/api/recipes?limit=1'));
  check('flood', '400 page loads in a minute get stopped', api.first429 !== null && api.first429 <= 301, `first 429 at #${api.first429}: "${api.msg}" ${JSON.stringify(api.codes)}`);

  await pause();
  const su = await flood(20, (i) => req('POST', '/api/auth/register', { json: { username: `spam${Date.now() % 100000}x${i}`, displayName: 'Spam', password: 'Password123' } }));
  check('flood', '20 sign-ups in a row get stopped', su.first429 !== null && su.first429 <= 11, `first 429 at #${su.first429}: "${su.msg}" ${JSON.stringify(su.codes)}`);
}

// ---------------------------------------------------------------- report
let fails = 0;
for (const r of results) {
  if (!r.ok) fails++;
  console.log(`${r.ok ? 'PASS' : 'FAIL'}  [${r.area}] ${r.name}${r.detail ? '  — ' + r.detail : ''}`);
}
console.log(`\n${results.length - fails}/${results.length} passed`);
