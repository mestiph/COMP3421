// Account (/account): stats, then tabs for Profile and Security. The danger
// zone (delete account) sits in an accordion inside Security.
import { $, html, render as paint, formatDate, initials, pad2, toast, confirmDialog, showFieldErrors, clearFieldErrors, clearErrorsOnInput, setBusy, passwordToggle } from '../dom.js';
import { api } from '../api.js';
import { session } from '../state.js';
import { tabsMarkup, initTabs } from '../components/tabs.js';
import { initAccordions } from '../components/accordion.js';
import { succeed, splitWords } from '../motion.js';

const field = (name, label, attrs, hint = '') => html`
  <div class="field">
    <label for="acc-${name}">${label}</label>
    ${hint ? html`<p class="hint" id="acc-${name}-hint">${hint}</p>` : ''}
    <input id="acc-${name}" name="${name}" ${attrs} aria-describedby="${hint ? `acc-${name}-hint ` : ''}acc-${name}-error">
    <p class="field-error" id="acc-${name}-error"></p>
  </div>`;

const skeleton = () => html`<div class="wrap page" aria-busy="true">
  <div class="skeleton skeleton--title skeleton--w40"></div>
  <div class="stats">${[1, 2, 3, 4].map(() => html`<div class="skeleton skeleton--stat"></div>`)}</div>
  <div class="skeleton skeleton--panel"></div>
</div>`;

export async function render({ main, navigate }) {
  paint(main, skeleton());
  const { user, stats } = await api.account();

  paint(main, html`<div class="wrap page">
    <div class="page-head profile-head">
      <span class="avatar avatar--xl" aria-hidden="true">${initials(user.displayName)}</span>
      <div>
        <p class="label">@${user.username}${user.role === 'admin' ? ' / admin' : ''} / since ${formatDate(user.createdAt)}</p>
        <h1 class="page-title display-title" tabindex="-1" data-title>Your <em>account</em></h1>
      </div>
    </div>

    <div class="stats">
      <a class="stat" href="/?view=mine"><span class="stat__label">Recipes added</span><span class="stat__num">${pad2(stats.recipes)}</span></a>
      <a class="stat" href="/?view=favorites"><span class="stat__label">Favorites</span><span class="stat__num">${pad2(stats.favorites)}</span></a>
      <a class="stat" href="/collections"><span class="stat__label">Collections</span><span class="stat__num">${pad2(stats.collections)}</span></a>
      <div class="stat stat--red" data-surface="red"><span class="stat__label">Times others saved your recipes</span><span class="stat__num">${pad2(stats.favoritesReceived)}</span></div>
    </div>

    <div class="tabs" data-tabs>
      ${tabsMarkup('acc', [{ id: 'profile', label: 'Profile' }, { id: 'security', label: 'Security' }], 'Account sections')}

      <section class="tab-panel" id="acc-panel-profile" role="tabpanel" aria-labelledby="acc-tab-profile" tabindex="0">
        <div class="panel" data-shake>
          <h2>Profile</h2>
          <form class="form" novalidate data-profile>
            <p class="form-alert" role="alert"></p>
            ${field('displayName', 'Display name', html`type="text" required maxlength="50" autocomplete="name" value="${user.displayName}"`, 'Shown on recipes you add.')}
            <div class="form-actions"><button class="btn btn--primary" type="submit">Save name</button></div>
          </form>
        </div>
      </section>

      <section class="tab-panel" id="acc-panel-security" role="tabpanel" aria-labelledby="acc-tab-security" tabindex="0" hidden>
        <div class="panel" data-shake>
          <h2>Change password</h2>
          <form class="form" novalidate data-password>
            <p class="form-alert" role="alert"></p>
            <input type="text" name="username" autocomplete="username" value="${user.username}" hidden>
            ${field('currentPassword', 'Current password', html`type="password" required autocomplete="current-password" maxlength="72"`)}
            ${field('newPassword', 'New password', html`type="password" required autocomplete="new-password" minlength="8" maxlength="72"`, 'At least 8 characters, with a letter and a number.')}
            <div class="form-actions"><button class="btn btn--primary" type="submit">Change password</button></div>
          </form>
        </div>

        <details class="accordion accordion--danger">
          <summary><span>Delete account <span class="accordion__hint">Danger zone</span></span><span class="acc-icon" aria-hidden="true"></span></summary>
          <div class="accordion__content">
            <div class="danger" data-shake>
              <p>This permanently deletes your account, the ${stats.recipes} ${stats.recipes === 1 ? 'recipe' : 'recipes'} you added, your favorites and your collections.</p>
              <form class="form inline-form" novalidate data-delete>
                <p class="form-alert" role="alert"></p>
                ${field('password', 'Confirm with your password', html`type="password" required autocomplete="current-password" maxlength="72"`)}
                <button class="btn btn--danger-solid" type="submit">Delete my account</button>
              </form>
            </div>
          </div>
        </details>
      </section>
    </div>
  </div>`);

  splitWords($('[data-title]', main), { delay: 60 }).classList.add('is-in');
  const tabs = initTabs($('[data-tabs]', main));
  initAccordions(main);
  main.querySelectorAll('input[type="password"]').forEach(passwordToggle);

  const wire = (selector, handler) => {
    const form = $(selector, main);
    clearErrorsOnInput(form);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearFieldErrors(form);
      const btn = form.querySelector('[type="submit"]');
      try {
        await handler(form, btn);
      } catch (err) {
        setBusy(btn, false);
        showFieldErrors(form, err.fields, err.message);
      }
    });
  };

  wire('[data-profile]', async (form, btn) => {
    const displayName = form.elements.displayName.value.trim();
    if (!displayName) { showFieldErrors(form, { displayName: 'Enter a display name.' }); return; }
    setBusy(btn, true);
    const { user: updated } = await api.updateAccount({ displayName });
    session.set(updated);
    succeed(btn, 'Saved');
    toast('Name saved.');
  });

  wire('[data-password]', async (form, btn) => {
    const currentPassword = form.elements.currentPassword.value;
    const newPassword = form.elements.newPassword.value;
    const errors = {};
    if (!currentPassword) errors.currentPassword = 'Enter your current password.';
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) errors.newPassword = 'Use at least 8 characters, with a letter and a number.';
    if (Object.keys(errors).length) { showFieldErrors(form, errors); return; }
    setBusy(btn, true);
    await api.changePassword({ currentPassword, newPassword });
    form.reset();
    succeed(btn, 'Changed');
    toast('Password changed.');
  });

  wire('[data-delete]', async (form, btn) => {
    const password = form.elements.password.value;
    if (!password) { showFieldErrors(form, { password: 'Enter your password to confirm.' }); return; }
    const ok = await confirmDialog({
      title: 'Delete your account?',
      message: 'Your account, recipes, favorites and collections will be permanently deleted. This can’t be undone.',
      confirmLabel: 'Delete account',
      danger: true,
    });
    if (!ok) return;
    setBusy(btn, true);
    await api.deleteAccount({ password });
    session.set(null, { quiet: true });   // the header updates with the next page
    toast('Your account was deleted.', { type: 'info' });
    navigate('/', { replace: true });
  });

  return () => tabs.destroy();
}
