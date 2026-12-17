// A save belongs to a tab. Checklist entries belong to a browser and account.
const intentKey = 'dishmark.pending-save';
const prefix = (user) => 'dishmark.cooking.' + (user?.id ?? 'guest') + '.';

// Accessing the storage object itself can throw in restricted browser contexts.
function storage(name) {
  try { return globalThis[name]; } catch { return null; }
}

function read(storage, key) {
  try { return JSON.parse(storage?.getItem(key) ?? 'null'); } catch { return null; }
}

// Keep an in-memory copy so same-tab navigation still works if storage is full.
let unsavedIntent = null;
export function rememberSave(id, next) {
  clearSave();
  const intent = { id, next, at: Date.now() };
  try { sessionStorage.setItem(intentKey, JSON.stringify(intent)); }
  catch { unsavedIntent = intent; }
}
export function clearSave() {
  unsavedIntent = null;
  storage('sessionStorage')?.removeItem(intentKey);
}
export function pendingSave(next) {
  const intent = unsavedIntent ?? read(storage('sessionStorage'), intentKey);
  if (Number.isSafeInteger(intent?.id) && intent.id > 0 && intent.next === next &&
      Date.now() - intent.at >= 0 && Date.now() - intent.at < 30 * 60_000) return intent;
  clearSave();
  return null;
}

function valid(entry) {
  const indices = (value) => Array.isArray(value) && value.every(i => Number.isSafeInteger(i) && i >= 0);
  return entry && Number.isSafeInteger(entry.id) && entry.id > 0 && typeof entry.title === 'string' &&
    Number.isFinite(entry.at) && typeof entry.version === 'string' && indices(entry.ingredients) &&
    indices(entry.steps) && (entry.ingredients.length || entry.steps.length);
}

export function forgetProgress(user, id) {
  storage('localStorage')?.removeItem(prefix(user) + id);
}
export function saveProgress(user, recipe, ingredients, steps) {
  if (!ingredients.length && !steps.length) {
    forgetProgress(user, recipe.id);
    return true;
  }
  const data = JSON.stringify({
    id: recipe.id, title: recipe.title, at: Date.now(), ingredients, steps,
    version: JSON.stringify([recipe.ingredients, recipe.instructions])
  });
  try { localStorage.setItem(prefix(user) + recipe.id, data); }
  catch { return false; }
  return true;
}
export function progressFor(user, recipe) {
  const entry = read(storage('localStorage'), prefix(user) + recipe.id);
  if (valid(entry) && entry.id === recipe.id &&
      entry.version === JSON.stringify([recipe.ingredients, recipe.instructions])) return entry;
  forgetProgress(user, recipe.id);
  return null;
}
export function latestProgress(user) {
  const store = storage('localStorage');
  if (!store) return null;
  let latest = null;
  const start = prefix(user);
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    if (!key?.startsWith(start)) continue;
    const entry = read(store, key);
    if (valid(entry) && key === start + entry.id && (!latest || entry.at > latest.at)) latest = entry;
  }
  return latest;
}
