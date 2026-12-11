// A save belongs to a tab. Checklist entries belong to a browser and account.
const intentKey = 'dishmark.pending-save';
const prefix = (user) => 'dishmark.cooking.' + (user?.id ?? 'guest') + '.';

function read(storage, key) {
  try { return JSON.parse(storage.getItem(key)); } catch { return null; }
}

export function rememberSave(id, next) {
  sessionStorage.setItem(intentKey, JSON.stringify({ id, next, at: Date.now() }));
}
export function clearSave() { sessionStorage.removeItem(intentKey); }
export function pendingSave(next) {
  const intent = read(sessionStorage, intentKey);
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
  localStorage.removeItem(prefix(user) + id);
}
export function saveProgress(user, recipe, ingredients, steps) {
  if (!ingredients.length && !steps.length) return forgetProgress(user, recipe.id);
  localStorage.setItem(prefix(user) + recipe.id, JSON.stringify({
    id: recipe.id, title: recipe.title, at: Date.now(), ingredients, steps,
    version: JSON.stringify([recipe.ingredients, recipe.instructions])
  }));
}
export function progressFor(user, recipe) {
  const entry = read(localStorage, prefix(user) + recipe.id);
  if (valid(entry) && entry.id === recipe.id &&
      entry.version === JSON.stringify([recipe.ingredients, recipe.instructions])) return entry;
  forgetProgress(user, recipe.id);
  return null;
}
export function latestProgress(user) {
  let latest = null;
  const start = prefix(user);
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key?.startsWith(start)) continue;
    const entry = read(localStorage, key);
    if (valid(entry) && key === start + entry.id && (!latest || entry.at > latest.at)) latest = entry;
  }
  return latest;
}
