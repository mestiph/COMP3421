// Tiny shared state: the logged-in user and a cached tag list.
import { api } from './api.js';

const listeners = new Set();
let user = null;
let tagsPromise = null;

export const session = {
  get user() { return user; },
  get isLoggedIn() { return !!user; },
  get isAdmin() { return !!user && user.role === 'admin'; },
  // { quiet: true } when a page change follows straight away: the header then
  // redraws as part of that page change instead of one frame before it, which
  // keeps the outgoing page intact for the page transition.
  set(next, { quiet = false } = {}) {
    user = next;
    if (!quiet) listeners.forEach((fn) => fn(user));
  },
  onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  async refresh() {
    const { user: u } = await api.me();
    this.set(u);
    return u;
  },
};

export const tagStore = {
  // Cached for the page lifetime; invalidated when an admin edits tags.
  load(force = false) {
    if (force || !tagsPromise) {
      tagsPromise = api.tags().then((r) => r.tags).catch((err) => { tagsPromise = null; throw err; });
    }
    return tagsPromise;
  },
  invalidate() { tagsPromise = null; },
};
