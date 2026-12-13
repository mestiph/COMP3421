// Thin wrapper around fetch for the DishMark JSON API.
// Every non-2xx response is thrown as an ApiError carrying the server's
// { code, message, fields } so views can show field-level feedback.

export class ApiError extends Error {
  constructor(status, { code = 'ERROR', message = 'Request failed.', fields } = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields || {};
  }
}

async function request(method, url, body, { signal } = {}) {
  const opts = { method, signal, headers: { Accept: 'application/json' }, credentials: 'same-origin' };
  if (body instanceof FormData) {
    opts.body = body; // browser sets multipart boundary
  } else if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }

  let res;
  try {
    res = await fetch(url, opts);
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new ApiError(0, { code: 'NETWORK', message: 'Could not reach the server. Check your connection and try again.' });
  }

  if (res.status === 204) return null;
  let data = null;
  try { data = await res.json(); } catch { /* non-JSON body */ }
  if (!res.ok) {
    throw new ApiError(res.status, (data && data.error) || { message: `Request failed (${res.status}).` });
  }
  return data;
}

const qs = (params) => {
  const s = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '' && v !== false) s.set(k, v === true ? '1' : v);
  });
  const str = s.toString();
  return str ? `?${str}` : '';
};

export const api = {
  // auth
  me: () => request('GET', '/api/auth/me'),
  login: (body) => request('POST', '/api/auth/login', body),
  register: (body) => request('POST', '/api/auth/register', body),
  logout: () => request('POST', '/api/auth/logout'),

  // account
  account: () => request('GET', '/api/account'),
  updateAccount: (body) => request('PATCH', '/api/account', body),
  changePassword: (body) => request('PUT', '/api/account/password', body),
  deleteAccount: (body) => request('DELETE', '/api/account', body),

  // recipes
  recipes: (params = {}, options) => request('GET', `/api/recipes${qs(params)}`, undefined, options),
  recipe: (id) => request('GET', `/api/recipes/${id}`),
  createRecipe: (formData) => request('POST', '/api/recipes', formData),
  updateRecipe: (id, formData) => request('PUT', `/api/recipes/${id}`, formData),
  deleteRecipe: (id) => request('DELETE', `/api/recipes/${id}`),
  setFeatured: (id, isFeatured) => request('PATCH', `/api/recipes/${id}/featured`, { isFeatured }),

  // favorites
  favorite: (id) => request('PUT', `/api/favorites/${id}`),
  unfavorite: (id) => request('DELETE', `/api/favorites/${id}`),

  // tags
  tags: () => request('GET', '/api/tags'),
  createTag: (name) => request('POST', '/api/tags', { name }),
  renameTag: (id, name) => request('PATCH', `/api/tags/${id}`, { name }),
  deleteTag: (id) => request('DELETE', `/api/tags/${id}`),

  // collections
  collections: () => request('GET', '/api/collections'),
  collection: (id) => request('GET', `/api/collections/${id}`),
  createCollection: (body) => request('POST', '/api/collections', body),
  updateCollection: (id, body) => request('PATCH', `/api/collections/${id}`, body),
  deleteCollection: (id) => request('DELETE', `/api/collections/${id}`),
  addToCollection: (id, recipeId) => request('PUT', `/api/collections/${id}/recipes/${recipeId}`),
  removeFromCollection: (id, recipeId) => request('DELETE', `/api/collections/${id}/recipes/${recipeId}`),

  // admin
  adminStats: () => request('GET', '/api/admin/stats'),
  adminUsers: () => request('GET', '/api/admin/users'),
  setRole: (id, role) => request('PATCH', `/api/admin/users/${id}`, { role }),
  deleteUser: (id) => request('DELETE', `/api/admin/users/${id}`),
};
