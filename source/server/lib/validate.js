// Small declarative validator used by every route that accepts input.
// Each rule returns either a cleaned value or throws a field message.
//
//   const data = validate(req.body, {
//     title: str({ min: 2, max: 100 }),
//     cookTime: int({ min: 1, max: 1440 }),
//   });
//
// On failure it throws a 400 HttpError with a `fields` map so the client can
// show the message beside the matching input.
const { badRequest } = require('./errors');

class FieldError extends Error {}

function str({ min = 0, max = 1000, required = true, pattern, patternMessage, multiline = false } = {}) {
  return (raw, label) => {
    if (raw === undefined || raw === null || raw === '') {
      if (required) throw new FieldError(`${label} is required.`);
      return '';
    }
    if (typeof raw !== 'string') throw new FieldError(`${label} must be text.`);
    // Normalise line endings, strip control chars (keep \n and \t in multiline text).
    let value = raw.replace(/\r\n?/g, '\n');
    value = multiline
      ? value.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '')
      : value.replace(/[\u0000-\u001F\u007F]/g, ' ');
    value = value.trim();
    if (multiline) value = value.split('\n').map((l) => l.trimEnd()).join('\n').replace(/\n{3,}/g, '\n\n');
    if (!value && required) throw new FieldError(`${label} is required.`);
    if (value.length < min) throw new FieldError(`${label} must be at least ${min} characters.`);
    if (value.length > max) throw new FieldError(`${label} must be at most ${max} characters.`);
    if (pattern && !pattern.test(value)) throw new FieldError(patternMessage || `${label} is not valid.`);
    return value;
  };
}

function int({ min = -Infinity, max = Infinity, required = true } = {}) {
  return (raw, label) => {
    if (raw === undefined || raw === null || raw === '') {
      if (required) throw new FieldError(`${label} is required.`);
      return null;
    }
    const s = typeof raw === 'number' ? String(raw) : typeof raw === 'string' ? raw.trim() : '';
    if (!/^-?\d+$/.test(s)) throw new FieldError(`${label} must be a whole number.`);
    const n = Number(s);
    if (n < min || n > max) throw new FieldError(`${label} must be between ${min} and ${max}.`);
    return n;
  };
}

// Password policy: 8–72 chars (bcrypt ignores bytes past 72), at least one
// letter and one digit. Not trimmed — spaces are allowed and significant.
function password() {
  return (raw, label) => {
    if (typeof raw !== 'string' || raw === '') throw new FieldError(`${label} is required.`);
    if (raw.length < 8) throw new FieldError(`${label} must be at least 8 characters.`);
    if (raw.length > 72) throw new FieldError(`${label} must be at most 72 characters.`);
    if (!/[A-Za-z]/.test(raw) || !/\d/.test(raw)) throw new FieldError(`${label} must include a letter and a number.`);
    return raw;
  };
}

function bool({ required = false } = {}) {
  return (raw, label) => {
    if (raw === undefined || raw === null || raw === '') {
      if (required) throw new FieldError(`${label} is required.`);
      return false;
    }
    if (raw === true || raw === 'true' || raw === '1' || raw === 1) return true;
    if (raw === false || raw === 'false' || raw === '0' || raw === 0) return false;
    throw new FieldError(`${label} must be true or false.`);
  };
}

function oneOf(values, { required = true, fallback } = {}) {
  return (raw, label) => {
    if (raw === undefined || raw === null || raw === '') {
      if (fallback !== undefined) return fallback;
      if (required) throw new FieldError(`${label} is required.`);
      return null;
    }
    if (!values.includes(raw)) throw new FieldError(`${label} must be one of: ${values.join(', ')}.`);
    return raw;
  };
}

// Accepts "1,2,3", ["1","2"], or [1,2] and returns unique positive ints.
function idList({ max = 20 } = {}) {
  return (raw, label) => {
    if (raw === undefined || raw === null || raw === '') return [];
    const parts = Array.isArray(raw) ? raw : String(raw).split(',');
    const ids = [];
    for (const p of parts) {
      const s = String(p).trim();
      if (!s) continue;
      if (!/^\d+$/.test(s) || Number(s) < 1) throw new FieldError(`${label} contains an invalid id.`);
      ids.push(Number(s));
    }
    const unique = [...new Set(ids)];
    if (unique.length > max) throw new FieldError(`${label} can have at most ${max} items.`);
    return unique;
  };
}

/**
 * @param {object} input   untrusted object (req.body / req.query)
 * @param {object} schema  { key: rule | [rule, 'Human label'] }
 */
function validate(input, schema) {
  const src = input && typeof input === 'object' ? input : {};
  const out = {};
  const fields = {};
  for (const [key, def] of Object.entries(schema)) {
    const [rule, label] = Array.isArray(def) ? def : [def, humanise(key)];
    try {
      out[key] = rule(src[key], label);
    } catch (err) {
      if (err instanceof FieldError) fields[key] = err.message;
      else throw err;
    }
  }
  if (Object.keys(fields).length) {
    throw badRequest('Some fields need attention.', fields);
  }
  return out;
}

function humanise(key) {
  const s = key.replace(/([A-Z])/g, ' $1').toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// Route param ids: /recipes/:id
function parseId(raw, what = 'Resource') {
  if (!/^\d+$/.test(String(raw)) || Number(raw) < 1 || Number(raw) > Number.MAX_SAFE_INTEGER) {
    throw badRequest(`${what} id must be a positive whole number.`);
  }
  return Number(raw);
}

module.exports = { validate, str, int, bool, oneOf, idList, password, parseId, FieldError };
