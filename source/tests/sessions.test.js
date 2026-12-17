// Sessions and password changes: an old token must stop working once the
// password it was issued under is replaced.
const { test } = require('node:test');
const assert = require('node:assert');
const { request, freshApp, loginAs } = require('./helpers');

test('changing the password signs out other devices and keeps this one signed in', async () => {
  const app = freshApp();
  const laptop = await loginAs(app, 'alice'); // session A
  const phone = await loginAs(app, 'alice'); // session B
  assert.equal((await phone.get('/api/account')).status, 200);

  const changed = await laptop
    .put('/api/account/password')
    .send({ currentPassword: 'Password123', newPassword: 'NewPass456' });
  assert.equal(changed.status, 200);

  assert.equal((await laptop.get('/api/account')).status, 200, 'the device that changed it stays signed in');
  assert.equal((await phone.get('/api/account')).status, 401, 'the other device is signed out');
});

test('after a password change the old password no longer logs in', async () => {
  const app = freshApp();
  const alice = await loginAs(app, 'alice');
  await alice.put('/api/account/password').send({ currentPassword: 'Password123', newPassword: 'NewPass456' });

  const oldPassword = await request(app).post('/api/auth/login').send({ username: 'alice', password: 'Password123' });
  assert.equal(oldPassword.status, 401);
  const newPassword = await request(app).post('/api/auth/login').send({ username: 'alice', password: 'NewPass456' });
  assert.equal(newPassword.status, 200);
});

test('a tampered session version is rejected', async () => {
  const app = freshApp();
  const alice = await loginAs(app, 'alice');
  // Sign a token for alice with a version the database does not have.
  const jwt = require('jsonwebtoken');
  const config = require('../server/config');
  const forged = jwt.sign({ sub: '2', sv: 99 }, config.jwtSecret, { expiresIn: '7d', algorithm: 'HS256' });

  const res = await request(app).get('/api/account').set('Cookie', `dishmark_session=${forged}`);
  assert.equal(res.status, 401);
  assert.equal((await alice.get('/api/account')).status, 200, 'the real session is untouched');
});
