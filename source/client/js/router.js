// History-API router for the single-page client.
// Each route maps a path pattern to a view module exporting
//   render(ctx) -> optional cleanup function
// where ctx = { main, params, query, navigate, isStale }.
//
// Page transitions use the View Transitions API where the browser supports it.
// transitions.js picks one of three for each navigation (photo / ink / liquid)
// and plays it. Browsers without the API get a short fade-up of the new view,
// and users who prefer reduced motion get an instant swap.
//
// Scroll memory: each history entry stores { prev, scrollY, anchor, pages } in
// history.state. "anchor" is the card/row you clicked ([data-anchor]) and where it
// sat on screen, so going Back puts that recipe exactly where it was, even if the
// page above it changed height. Links marked data-back (the recipe page's
// "All recipes") use history.back() when they lead to the page you came from.
import { session } from './state.js';
import { $, render, html } from './dom.js';
import { reduceMotion, wait } from './motion.js';
import { chooseTransition, playTransition, endTransition, takePress, TRANSITION_CLASSES } from './transitions.js';

const routes = [];
let cleanup = null;
let navToken = 0;
let currentPath = location.pathname;
let currentUrl = location.pathname + location.search;
let lastClicked = null;
const afterNavigate = new Set();

export function route(pattern, load, opts = {}) {
  const keys = [];
  const regex = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '(\\d+)'; }) + '/?$');
  routes.push({ regex, keys, load, ...opts });
}

export function onNavigate(fn) { afterNavigate.add(fn); }

// Saves where the current page is scrolled (and which item was clicked) into
// its history entry, just before leaving it.
function rememberScroll() {
  const el = lastClicked?.closest?.('[data-anchor]');
  const anchor = el && el.isConnected
    ? { key: el.dataset.anchor, top: Math.round(el.getBoundingClientRect().top) } : null;
  try { history.replaceState({ ...(history.state || {}), scrollY: Math.round(window.scrollY), anchor }, ''); } catch { /* ignore */ }
}

export function navigate(to, { replace = false } = {}) {
  const url = new URL(to, location.origin);
  const target = url.pathname + url.search + url.hash;
  if (replace) history.replaceState({ prev: history.state?.prev ?? null }, '', target);
  else {
    rememberScroll();
    history.pushState({ prev: location.pathname + location.search }, '', target);
  }
  return resolve();
}

// For links marked data-back: if this page was opened from the link's
// destination, step back through history instead (which restores the scroll
// position). Returns false when a normal navigation is needed.
function backInstead(url) {
  const prev = history.state?.prev;
  if (!prev || new URL(prev, location.origin).pathname !== url.pathname) return false;
  rememberScroll();
  history.back();
  return true;
}

// Update the query string without re-rendering (gallery filters use this).
export function setQuery(params) {
  const url = new URL(location.href);
  url.search = '';
  Object.entries(params).forEach(([k, v]) => { if (v !== '' && v !== null && v !== undefined && v !== false) url.searchParams.set(k, v); });
  history.replaceState(history.state, '', url.pathname + url.search);
  currentUrl = url.pathname + url.search;
}

// ---- Shared-element helpers ----------------------------------------------------
const RECIPE_PATH = /^\/recipes\/(\d+)$/;
const inViewport = (el) => {
  const r = el.getBoundingClientRect();
  return r.bottom > 0 && r.top < window.innerHeight && r.width > 0;
};

// Gives one element (the photo of the recipe being opened/closed) the shared
// transition name, so the browser morphs it between the two pages. Returns it.
function nameShared(id, preferred) {
  let el = preferred?.closest('[data-vt-scope]')?.querySelector(`[data-vt-media="${id}"]`)
    || preferred?.closest(`[data-vt-media="${id}"]`);
  if (!el || !inViewport(el)) el = [...document.querySelectorAll(`#main [data-vt-media="${id}"]`)].find(inViewport);
  if (!el) return null;
  el.style.viewTransitionName = 'recipe-media';
  el.dataset.vtNamed = '';
  return el;
}
function clearShared() {
  document.querySelectorAll('[data-vt-named]').forEach((el) => {
    el.style.viewTransitionName = '';
    delete el.dataset.vtNamed;
  });
}
// What the flying photo needs to know about each end: its corners and shadow
// (so they carry through the flight) and its size.
function measure(el) {
  const r = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  return { radius: cs.borderRadius || '0px', shadow: cs.boxShadow || 'none', area: r.width * r.height };
}

let transitionSeq = 0;
async function transition(run, { fromPath, toPath, initial, pop }) {
  if (initial || !document.startViewTransition || reduceMotion()) { await run(); return; }
  const root = document.documentElement;
  const seq = ++transitionSeq;
  // The photo can fly when a recipe is opened, or when you go back from one to
  // the page you came from (Back, or "All recipes").
  const opening = toPath.match(RECIPE_PATH)?.[1];
  const closing = !opening && (pop || lastClicked?.hasAttribute?.('data-back')) ? fromPath.match(RECIPE_PATH)?.[1] : null;
  const id = opening || closing;
  clearShared();
  root.classList.remove('vt-photo-lost', ...TRANSITION_CLASSES);
  const fromEl = id ? nameShared(id, lastClicked) : null;
  const plan = chooseTransition({ photo: !!fromEl, pop, link: lastClicked, press: takePress() });
  if (fromEl) plan.from = measure(fromEl);
  root.classList.add('vt-active', `vt-${plan.kind}`);

  let rendered;
  const vt = document.startViewTransition(async () => {
    rendered = run();
    // Wait for the new view, but never freeze the screen for long on a slow network.
    await Promise.race([rendered, wait(450)]);
    if (fromEl) {
      const toEl = nameShared(id, null);
      plan.to = toEl ? measure(toEl) : null;
      // Nowhere to land (the card is off screen): the photo fades with the page.
      if (!toEl) root.classList.add('vt-photo-lost');
    }
  });
  vt.ready.then(() => playTransition(plan), () => {});
  vt.updateCallbackDone.catch(() => {});
  await vt.finished.catch(() => {});
  endTransition();
  // A newer navigation may have cut this one short: leave its setup alone.
  if (seq === transitionSeq) {
    clearShared();
    root.classList.remove('vt-active', 'vt-photo-lost', ...TRANSITION_CLASSES);
  }
  await rendered;
}

// Puts a page back where it was: by the clicked item if it is on the page,
// otherwise by the saved scroll offset. Returns the item, if found.
function restoreScroll(state) {
  if (!state) return null;
  const a = state.anchor;
  const el = a && document.querySelector(`#main [data-anchor="${CSS.escape(String(a.key))}"]`);
  if (el) {
    window.scrollTo(0, window.scrollY + el.getBoundingClientRect().top - a.top);
    return el;
  }
  if (state.scrollY) window.scrollTo(0, state.scrollY);
  return null;
}

// A page reloaded or re-opened with the browser's Back/Forward buttons.
const cameBackFromHistory = () => performance.getEntriesByType?.('navigation')[0]?.type === 'back_forward';

async function resolve({ initial = false, pop = false } = {}) {
  const token = ++navToken;
  const host = $('#main');
  // Each view gets a fresh container, so its event listeners are discarded
  // together with its DOM when the next view renders.
  const main = document.createElement('div');
  main.className = 'view';
  const fromPath = currentPath;
  const path = location.pathname;
  const query = Object.fromEntries(new URLSearchParams(location.search));
  const hash = location.hash.slice(1);
  const restoring = pop || (initial && cameBackFromHistory());
  let focusTarget = null;

  let match = null;
  const params = {};
  for (const r of routes) {
    const m = path.match(r.regex);
    if (m) {
      match = r;
      r.keys.forEach((k, i) => { params[k] = Number(m[i + 1]); });
      break;
    }
  }
  if (!match) match = routes.find((r) => r.notFound);

  // Guards
  if (match.auth && !session.isLoggedIn) {
    return navigate(`/login?next=${encodeURIComponent(path + location.search)}`, { replace: true });
  }
  if (match.guestOnly && session.isLoggedIn) {
    return navigate(query.next && query.next.startsWith('/') && !query.next.startsWith('//') ? query.next : '/', { replace: true });
  }

  let view;
  try {
    view = await match.load();
  } catch (err) {
    view = { render: () => { throw err; } };
  }
  if (token !== navToken) return; // a newer navigation started
  currentPath = path;
  currentUrl = path + location.search;

  const run = async () => {
    if (cleanup) { try { cleanup(); } catch { /* ignore */ } cleanup = null; }
    afterNavigate.forEach((fn) => fn(path));
    document.title = match.title ? `${match.title} · DishMark` : 'DishMark';
    host.replaceChildren(main);
    if (!initial) window.scrollTo(0, 0);
    try {
      const result = await view.render({ main, params, query, navigate, isStale: () => token !== navToken });
      if (token !== navToken) { if (typeof result === 'function') result(); return; }
      cleanup = typeof result === 'function' ? result : null;
    } catch (err) {
      if (token !== navToken) return;
      render(main, html`<div class="wrap page"><div class="not-found">
        <p class="label">Error</p>
        <h1 class="page-title" tabindex="-1">This page didn't load</h1>
        <p>${err && err.message ? err.message : 'Something went wrong.'}</p>
        <a class="btn btn--primary" href="/">Back to recipes</a>
      </div></div>`);
    }
    if (token !== navToken) return;
    // Back/Forward: return to the item you opened. A link with a #section
    // (e.g. "All recipes" -> /#recipes) lands on that section.
    const item = restoring ? restoreScroll(history.state) : null;
    if (item) focusTarget = item.matches('a[href]') ? item : item.querySelector('a[href]');
    else if (hash && !restoring) {
      const section = document.getElementById(hash);
      if (section && main.contains(section)) {
        section.scrollIntoView({ block: 'start' });
        focusTarget = section.querySelector('h1[tabindex], h2[tabindex]') || null;
      }
    }
  };

  await transition(run, { fromPath, toPath: path, initial, pop });
  lastClicked = null;
  // The pointer may now be over different content: refresh the cursor's label.
  document.dispatchEvent(new CustomEvent('dm:cursor-refresh'));
  if (token !== navToken || initial) return;
  // Move focus to what the user came back to, or to the new page's heading.
  (focusTarget || $('.page-title', main) || host).focus({ preventScroll: true });
}

export function startRouter() {
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  // Intercept same-origin link clicks so navigation doesn't reload the page.
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest('a[href]');
    if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin || url.pathname.startsWith('/api') || url.pathname.startsWith('/uploads')) return;
    if (url.hash && url.pathname === location.pathname && url.search === location.search) return; // in-page anchor
    e.preventDefault();
    lastClicked = a;
    if (a.hasAttribute('data-back') && backInstead(url)) return;
    navigate(url.pathname + url.search + url.hash);
  });
  window.addEventListener('popstate', () => {
    // A same-page #fragment (e.g. the skip link) is not a new page: leave it to the browser.
    if (location.pathname + location.search === currentUrl) return;
    resolve({ pop: true });
  });
  return resolve({ initial: true });
}
