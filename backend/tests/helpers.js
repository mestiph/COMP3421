// Shared test setup. Each test file runs in its own process (node --test), gets
// a fresh seeded in-memory SQLite database and a temporary upload folder.
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.NODE_ENV = 'test';
process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dishmark-test-uploads-'));
process.env.MAX_UPLOAD_MB = '1';

const request = require('supertest');
const sharp = require('sharp');
const { resetForTests } = require('../server/db');
const { createApp } = require('../server/app');

function freshApp() {
  resetForTests();
  return createApp();
}

// Returns a supertest agent that keeps the session cookie between requests.
async function loginAs(app, username, password = username === 'admin' ? 'Admin@2026' : 'Password123') {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ username, password });
  if (res.status !== 200) throw new Error(`login failed for ${username}: ${res.status}`);
  return agent;
}

// A real image buffer (default: 2000x1500 JPEG).
function makeImage({ width = 2000, height = 1500, format = 'jpeg' } = {}) {
  return sharp({ create: { width, height, channels: 3, background: { r: 200, g: 80, b: 40 } } })[format]().toBuffer();
}

const validRecipe = {
  title: 'Test Noodles',
  cookTime: '12',
  servings: '2',
  ingredients: '200 g noodles\n1 tbsp soy sauce',
  instructions: 'Boil noodles.\nToss with sauce.',
  sidenote: 'Quick lunch.',
  tagIds: '1,6',
};

// Attach recipe fields to a multipart supertest request.
function withFields(req, fields) {
  for (const [k, v] of Object.entries(fields)) req.field(k, v);
  return req;
}

const uploadDir = process.env.UPLOAD_DIR;
const uploadedFiles = () => fs.readdirSync(uploadDir).filter((f) => f.endsWith('.webp'));

module.exports = { request, freshApp, loginAs, makeImage, validRecipe, withFields, uploadDir, uploadedFiles };
