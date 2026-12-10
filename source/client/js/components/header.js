// Site header: desktop navigation, the account dropdown, and the mobile drawer.
// Re-renders when login state or the route changes.
import { $, $$, html, render, icons, btnIcon, initials, pad2, toast } from '../dom.js';
import { session } from '../state.js';
import { api } from '../api.js';
import { navigate, onNavigate } from '../router.js';
import { reduceMotion } from '../motion.js';

const nav = () => $('#site-nav');
const toggle = () => $('.nav-toggle');
let drawAbort = null;
let drawer = null;

// Which top-level nav item a path belongs to.
function sectionOf(path) {
  if (path === '/recipes/new') return '/recipes/new';
  for (const s of ['/collections', '/admin', '/account', '/login', '/register']) if (path.startsWith(s)) return s;
  if (path === '/' || path.startsWith('/recipes')) return '/';
  return '';
}

// Text that rolls up on hover: the second copy is hidden from screen readers.
const roll = (text) => html`<span class="roll"><span class="roll__a">${text}</span><span class="roll__b" aria-hidden="true">${text}</span></span>`;
const current = (href, s) => (href === s ? html`aria-current="page"` : '');

function accountMenu(u) {
  return html`<div class="dropdown" data-dropdown>
    <button type="button" class="account-btn" aria-expanded="false" aria-controls="account-menu" data-dropdown-trigger>
      <span class="avatar" aria-hidden="true">${initials(u.displayName)}</span>
      <span class="account-btn__name">${u.displayName}</span>
      <span class="account-btn__chev">${icons.chevronDown}</span>
    </button>
    <div class="dropdown__menu" id="account-menu" hidden>
      <div class="dropdown__head">
        <span class="avatar avatar--lg" aria-hidden="true">${initials(u.displayName)}</span>
        <div><strong>${u.displayName}</strong><span class="mono">@${u.username}${u.role === 'admin' ? ' / admin' : ''}</span></div>
      </div>
      <ul class="dropdown__list">
        <li><a class="dropdown__item" href="/account">${icons.user}Account settings</a></li>
        <li><a class="dropdown__item" href="/?view=mine">${icons.edit}Your recipes</a></li>
        <li><a class="dropdown__item" href="/?view=favorites">${icons.ribbonSolid}Favorites</a></li>
        <li><a class="dropdown__item" href="/collections">${icons.folder}Collections</a></li>
      </ul>
      <button type="button" class="dropdown__item dropdown__item--danger" data-logout>${icons.logout}Log out</button>
    </div>
  </div>`;
}

async function logout() {
  try { await api.logout(); } catch { /* clear locally regardless */ }
  session.set(null, { quiet: true });   // the header updates with the next page
  toast('Logged out. See you next meal.', { type: 'info' });
  navigate('/');
}

// ---- Dropdown (disclosure pattern with arrow-key support) ----
function wireDropdown(root, signal) {
  const trigger = $('[data-dropdown-trigger]', root);
  const menu = $('.dropdown__menu', root);
  if (!trigger || !menu) return;
  const items = () => $$('.dropdown__item', menu);
  let open = false;
  let hideTimer = 0;

  const setOpen = (on, { focusFirst = false, returnFocus = false } = {}) => {
    if (on === open) return;
    open = on;
    trigger.setAttribute('aria-expanded', String(on));
    clearTimeout(hideTimer);
    if (on) {
      menu.hidden = false;
      requestAnimationFrame(() => menu.classList.add('is-open'));
      if (focusFirst) items()[0]?.focus();
    } else {
      menu.classList.remove('is-open');
      hideTimer = setTimeout(() => { if (!open) menu.hidden = true; }, reduceMotion() ? 0 : 220);
      if (returnFocus) trigger.focus();
    }
  };

  trigger.addEventListener('click', () => setOpen(!open));
  trigger.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true, { focusFirst: true }); }
  });
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && open) { e.preventDefault(); setOpen(false, { returnFocus: true }); return; }
    const list = items();
    const i = list.indexOf(document.activeElement);
    if (i < 0) return;
    let next = null;
    if (e.key === 'ArrowDown') next = list[(i + 1) % list.length];
    if (e.key === 'ArrowUp') next = list[(i - 1 + list.length) % list.length];
    if (e.key === 'Home') next = list[0];
    if (e.key === 'End') next = list[list.length - 1];
    if (next) { e.preventDefault(); next.focus(); }
  });
  root.addEventListener('focusout', (e) => { if (open && !root.contains(e.relatedTarget)) setOpen(false); });
  document.addEventListener('pointerdown', (e) => { if (open && !root.contains(e.target)) setOpen(false); }, { signal });
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
}

// ---- Mobile drawer (a modal <dialog>, so focus is trapped and Esc works) ----
function setToggle(open) {
  toggle().classList.toggle('is-x', open);
  toggle().setAttribute('aria-expanded', String(open));
}

function closeDrawer(immediate = false) {
  const d = drawer;
  if (!d || !d.open) return;
  setToggle(false);
  if (immediate || reduceMotion()) { d.close(); return; }
  d.classList.add('is-closing');
  const done = () => { d.classList.remove('is-closing'); if (d.open) d.close(); };
  const onEnd = (e) => { if (e.target === d) { d.removeEventListener('animationend', onEnd); done(); } };
  d.addEventListener('animationend', onEnd);
  setTimeout(done, 500);
}

function ensureDrawer() {
  if (drawer) return drawer;
  drawer = document.createElement('dialog');
  drawer.className = 'drawer';
  drawer.setAttribute('aria-label', 'Menu');
  drawer.dataset.surface = 'red';
  document.body.append(drawer);
  drawer.addEventListener('cancel', (e) => { e.preventDefault(); closeDrawer(); });
  drawer.addEventListener('click', (e) => {
    if (e.target === drawer || e.target.closest('[data-close]')) closeDrawer();
    else if (e.target.closest('a')) closeDrawer(true); // the page transition takes over
  });
  // Swipe the drawer to the right to close it.
  let sx = null;
  drawer.addEventListener('pointerdown', (e) => { if (!e.target.closest('a, button')) sx = e.clientX; });
  drawer.addEventListener('pointermove', (e) => {
    if (sx === null) return;
    drawer.style.transform = `translateX(${Math.max(0, e.clientX - sx)}px)`;
  });
  const end = (e) => {
    if (sx === null) return;
    const dx = e.clientX - sx;
    sx = null;
    drawer.style.transform = '';
    if (dx > 80) closeDrawer();
  };
  drawer.addEventListener('pointerup', end);
  drawer.addEventListener('pointercancel', end);
  window.addEventListener('resize', () => { if (window.innerWidth >= 896) closeDrawer(true); });
  return drawer;
}

function drawDrawer(u, s) {
  const items = [
    { href: u ? '/' : '/#recipes', label: 'Recipes' },
    u && { href: '/collections', label: 'Collections' },
    u && { href: '/recipes/new', label: 'New recipe' },
    u && u.role === 'admin' && { href: '/admin', label: 'Admin' },
    u && { href: '/account', label: 'Account' },
    !u && { href: '/login', label: 'Log in' },
    !u && { href: '/register', label: 'Create account' },
  ].filter(Boolean);
  render(ensureDrawer(), html`<div class="drawer__panel">
    <div class="drawer__top">
      <span class="label">Menu</span>
      <button type="button" class="drawer__close" data-close aria-label="Close menu">
        <span class="burger is-x" aria-hidden="true"><span></span><span></span><span></span></span>
      </button>
    </div>
    <nav aria-label="Main">
      <ol class="drawer__links">
        ${items.map((it, i) => html`<li><a class="drawer__link" href="${it.href}" ${current(it.href.split('#')[0], s)}>
          <span class="drawer__num">${pad2(i + 1)}</span><span class="drawer__text">${it.label}</span></a></li>`)}
      </ol>
    </nav>
    <div class="drawer__foot">
      ${u ? html`<div class="drawer__user"><span class="avatar" aria-hidden="true">${initials(u.displayName)}</span>
          <div><strong>${u.displayName}</strong><span class="mono">@${u.username}</span></div></div>
          <button type="button" class="btn btn--cream btn--sm" data-logout>Log out</button>`
        : html`<p>Save favorites and add your own recipes with a free account.</p>`}
    </div>
  </div>`);
  $('[data-logout]', drawer)?.addEventListener('click', () => { closeDrawer(true); logout(); });
}

function draw(path = location.pathname) {
  drawAbort?.abort();
  drawAbort = new AbortController();
  const u = session.user;
  const s = sectionOf(path);
  render(nav(), html`
    <ul class="nav-list">
      <li><a class="nav-link" href="${u ? '/' : '/#recipes'}" ${current('/', s)}>${roll('Recipes')}</a></li>
      ${u ? html`<li><a class="nav-link" href="/collections" ${current('/collections', s)}>${roll('Collections')}</a></li>` : ''}
      ${u && u.role === 'admin' ? html`<li><a class="nav-link" href="/admin" ${current('/admin', s)}>${roll('Admin')}</a></li>` : ''}
    </ul>
    <div class="nav-actions">
      ${u ? accountMenu(u) : html`<a class="nav-link" href="/login" ${current('/login', s)}>${roll('Log in')}</a>`}
      ${u ? html`<a class="btn btn--primary btn--sm" href="/recipes/new">New recipe${btnIcon('plus')}</a>`
        : html`<a class="btn btn--red btn--sm" href="/register">Create account${btnIcon('arrowUpRight')}</a>`}
    </div>`);
  wireDropdown(nav(), drawAbort.signal);
  $('[data-logout]', nav())?.addEventListener('click', logout);
  drawDrawer(u, s);
}

export function initHeader() {
  toggle().addEventListener('click', () => {
    const d = ensureDrawer();
    if (d.open) { closeDrawer(); return; }
    d.classList.remove('is-closing');
    d.showModal();
    setToggle(true);
    document.dispatchEvent(new CustomEvent('dm:toplayer'));
  });
  session.onChange(() => draw());
  onNavigate((path) => { closeDrawer(true); draw(path); });
  draw();
}
