const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
let journey;
function storage() {
  const data = new Map();
  return {
    get length() { return data.size; },
    key: i => [...data.keys()][i],
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key)
  };
}
const recipe = { id: 2, title: 'Oats', ingredients: 'Oats', instructions: 'Stir' };
beforeEach(async () => {
  journey = await import('../client/js/journey.mjs');
  for (const key of ['localStorage','sessionStorage']) {
    Object.defineProperty(globalThis, key, { value: storage(), configurable: true });
  }
});
test('save intent survives retries, expires, and can be cancelled', () => {
  journey.rememberSave(2, '/recipes/2');
  assert.equal(journey.pendingSave('/recipes/2').id, 2);
  const key = sessionStorage.key(0);
  const intent = JSON.parse(sessionStorage.getItem(key));
  sessionStorage.setItem(key, JSON.stringify({ ...intent, at: Date.now() - 31 * 60_000 }));
  assert.equal(journey.pendingSave('/recipes/2'), null);
  journey.rememberSave(2, '/recipes/2');
  journey.clearSave();
  assert.equal(journey.pendingSave('/recipes/2'), null);
});
test('cooking state is scoped to guest or account and invalidated after editing', () => {
  const owner = { id: 1 };
  journey.saveProgress(owner, recipe, [0], []);
  assert.equal(journey.latestProgress(null), null);
  assert.equal(journey.latestProgress({ id: 2 }), null);
  assert.deepEqual(journey.progressFor(owner, recipe).ingredients, [0]);
  assert.equal(journey.progressFor(owner, { ...recipe, instructions: 'Bake' }), null);
  assert.equal(journey.latestProgress(owner), null);
});
test('invalid local entries never become resume links', () => {
  journey.saveProgress(null, recipe, [], [0]);
  const key = localStorage.key(0);
  for (const invalid of ['{', 'null', '{"steps":false}']) {
    localStorage.setItem(key, invalid);
    assert.equal(journey.latestProgress(null), null);
    assert.equal(journey.progressFor(null, recipe), null);
  }
});
