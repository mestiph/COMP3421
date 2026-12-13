// Log in (/login) and create account (/register): a red panel with a big
// statement, and the form.
import { $, html, render as paint, btnIcon, showFieldErrors, clearFieldErrors, clearErrorsOnInput, setBusy, toast, passwordToggle } from '../dom.js';
import { api } from '../api.js';
import { pendingSave, clearSave } from '../journey.mjs';
import { session } from '../state.js';
import { initAccordions } from '../components/accordion.js';
import { splitWords } from '../motion.js';

// After logging in, only go back to a page on this site (never "//other.site" or "/\other.site").
const safeNext = (next) => (typeof next === 'string' && /^\/(?![\/\\])[^\\\s]*$/.test(next) ? next : '/');

const field = (name, label, attrs, hint = '') => html`
  <div class="field">
    <label for="a-${name}">${label}</label>
    ${hint ? html`<p class="hint" id="a-${name}-hint">${hint}</p>` : ''}
    <input id="a-${name}" name="${name}" ${attrs} aria-describedby="${hint ? `a-${name}-hint ` : ''}a-${name}-error">
    <p class="field-error" id="a-${name}-error"></p>
  </div>`;

const artPanel = (num, big, accent) => html`<div class="auth__art" data-surface="red">
  <p class="label">${num}</p>
  <p class="auth__big" aria-hidden="true">${big} <em>${accent}</em></p>
</div>`;

async function returnFromAuth(next, navigate) {
  const intent = pendingSave(next);
  clearSave();
  if (!intent) return navigate(next, { replace: true });
  const save = () => api.favorite(intent.id);
  try {
    await save();
    toast('Saved to favorites.');
    return navigate(next, { replace: true });
  } catch {
    await navigate(next, { replace: true });
    const view = document.querySelector('#main .view');
    if (!view || location.pathname !== new URL(next, location.origin).pathname) return;
    const banner = document.createElement('div');
    banner.className = 'wrap save-retry';
    paint(banner, html`<p role="alert">Your recipe could not be saved.</p><button class="btn btn--secondary">Retry save</button>`);
    view.prepend(banner);
    const retry = banner.querySelector('button');
    retry.focus();
    retry.onclick = async () => {
      retry.disabled = true;
      try {
        await save();
        if (banner.isConnected) { toast('Saved to favorites.'); navigate(next, { replace: true }); }
      } catch { retry.disabled = false; retry.focus(); }
    };
  }
}

function afterRender(main) {
  splitWords($('.page-title', main), { delay: 80 }).classList.add('is-in');
  main.querySelectorAll('input[type="password"]').forEach(passwordToggle);
  initAccordions(main);
}

export function renderLogin({ main, query, navigate }) {
  const next = safeNext(query.next);
  paint(main, html`<div class="auth">
    ${artPanel('01 / Log in', 'Your recipes', 'are waiting.')}
    <div class="auth__panel">
      <div class="auth__card" data-shake>
        <h1 class="page-title display-title" tabindex="-1">Welcome <em>back.</em></h1>
        <p class="auth__lede">Pick up where you left off with your favorites and collections.</p>
        <form class="form" novalidate data-form>
          <p class="form-alert" role="alert" tabindex="-1"></p>
          ${field('username', 'Username', html`type="text" autocomplete="username" autocapitalize="none" spellcheck="false" required maxlength="30"`)}
          ${field('password', 'Password', html`type="password" autocomplete="current-password" required maxlength="72"`)}
          <button class="btn btn--red btn--block" type="submit">Log in${btnIcon('arrow', 'nudge')}</button>
        </form>
        ${pendingSave(next) ? html`<p><a href="${next}">Cancel and return to recipes</a></p>` : ''}
        <p class="auth__switch">New to DishMark? <a href="/register${query.next ? `?next=${encodeURIComponent(next)}` : ''}">Create an account</a></p>
        <details class="accordion accordion--soft">
          <summary><span>Sample accounts for testing</span><span class="acc-icon" aria-hidden="true"></span></summary>
          <div class="accordion__content">
            <dl class="test-accounts">
              <dt>alice</dt><dd>Password123</dd>
              <dt>bob</dt><dd>Password123</dd>
              <dt>admin</dt><dd>Admin@2026 (admin role)</dd>
            </dl>
          </div>
        </details>
      </div>
    </div>
  </div>`);
  afterRender(main);

  const form = $('[data-form]', main);
  clearErrorsOnInput(form);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearFieldErrors(form);
    const username = form.elements.username.value.trim();
    const password = form.elements.password.value;
    const errors = {};
    if (!username) errors.username = 'Enter your username.';
    if (!password) errors.password = 'Enter your password.';
    if (Object.keys(errors).length) { showFieldErrors(form, errors); return; }

    const btn = form.querySelector('[type="submit"]');
    setBusy(btn, true);
    try {
      const { user } = await api.login({ username, password });
      session.set(user, { quiet: true });   // the header updates with the next page
      toast(`Welcome back, ${user.displayName}.`);
      await returnFromAuth(next, navigate);
    } catch (err) {
      setBusy(btn, false);
      showFieldErrors(form, err.fields, err.message);
      if (!Object.keys(err.fields).length) form.elements.password.select();
    }
  });
}

export function renderRegister({ main, query, navigate }) {
  const next = safeNext(query.next);
  paint(main, html`<div class="auth">
    ${artPanel('01 / Join', 'Every dish', 'worth keeping.')}
    <div class="auth__panel">
      <div class="auth__card" data-shake>
        <h1 class="page-title display-title" tabindex="-1">Join the <em>kitchen.</em></h1>
        <p class="auth__lede">Save favorites, build collections and add your own recipes.</p>
        <form class="form" novalidate data-form>
          <p class="form-alert" role="alert" tabindex="-1"></p>
          ${field('displayName', 'Your name', html`type="text" autocomplete="name" required maxlength="50"`, 'Shown on recipes you add.')}
          ${field('username', 'Username', html`type="text" autocomplete="username" autocapitalize="none" spellcheck="false" required minlength="3" maxlength="30"`, '3–30 letters, numbers or underscores. Used to log in.')}
          ${field('password', 'Password', html`type="password" autocomplete="new-password" required minlength="8" maxlength="72"`, 'At least 8 characters, with a letter and a number.')}
          ${field('confirm', 'Confirm password', html`type="password" autocomplete="new-password" required maxlength="72"`)}
          <button class="btn btn--red btn--block" type="submit">Create account${btnIcon('arrowUpRight')}</button>
        </form>
        ${pendingSave(next) ? html`<p><a href="${next}">Cancel and return to recipes</a></p>` : ''}
        <p class="auth__switch">Already have an account? <a href="/login${query.next ? `?next=${encodeURIComponent(next)}` : ''}">Log in</a></p>
      </div>
    </div>
  </div>`);
  afterRender(main);

  const form = $('[data-form]', main);
  clearErrorsOnInput(form);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearFieldErrors(form);
    const v = (n) => form.elements[n].value;
    const body = { displayName: v('displayName').trim(), username: v('username').trim(), password: v('password') };
    const errors = {};
    if (!body.displayName) errors.displayName = 'Enter your name.';
    if (!/^[A-Za-z0-9_]{3,30}$/.test(body.username)) errors.username = 'Use 3–30 letters, numbers or underscores.';
    if (body.password.length < 8 || !/[A-Za-z]/.test(body.password) || !/\d/.test(body.password)) errors.password = 'Use at least 8 characters, with a letter and a number.';
    if (!errors.password && v('confirm') !== body.password) errors.confirm = 'Passwords don’t match.';
    if (Object.keys(errors).length) { showFieldErrors(form, errors); return; }

    const btn = form.querySelector('[type="submit"]');
    setBusy(btn, true);
    try {
      const { user } = await api.register(body);
      session.set(user, { quiet: true });   // the header updates with the next page
      toast(`Welcome to DishMark, ${user.displayName}.`);
      await returnFromAuth(next, navigate);
    } catch (err) {
      setBusy(btn, false);
      showFieldErrors(form, err.fields, err.message);
    }
  });
}
