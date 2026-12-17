// Admin (/admin): site stats, then tabs for Tags (CRUD) and Users (roles,
// delete). The server enforces role=admin on every admin and tag-write route;
// this view only hides controls for non-admins.
import { $, html, render as paint, formatDate, initials, pad2, toast, confirmDialog, showFieldErrors, clearFieldErrors, setBusy } from '../dom.js';
import { api } from '../api.js';
import { session, tagStore } from '../state.js';
import { tabsMarkup, initTabs } from '../components/tabs.js';
import { flip, removeWithFlip, succeed, splitWords } from '../motion.js';

const skeleton = () => html`<div class="wrap page" aria-busy="true">
  <div class="skeleton skeleton--title skeleton--w40"></div>
  <div class="stats">${[1, 2, 3, 4, 5, 6].map(() => html`<div class="skeleton skeleton--stat"></div>`)}</div>
  <div class="skeleton skeleton--panel"></div>
</div>`;

export async function render({ main }) {
  if (!session.isAdmin) {
    paint(main, html`<div class="wrap page"><div class="not-found">
      <p class="label">403 / Admins only</p>
      <h1 class="page-title" tabindex="-1">This page is for admins</h1>
      <p>Your account doesn't have admin access.</p>
      <a class="btn btn--primary" href="/">Back to recipes</a></div></div>`);
    return;
  }

  paint(main, skeleton());
  const [{ stats }, { users }, tags] = await Promise.all([api.adminStats(), api.adminUsers(), tagStore.load(true)]);
  let tagList = tags;

  const stat = (label, n, red = false) => html`<div class="stat${red ? ' stat--red' : ''}" ${red ? html`data-surface="red"` : ''}>
    <span class="stat__label">${label}</span><span class="stat__num">${pad2(n)}</span></div>`;

  paint(main, html`<div class="wrap page">
    <div class="page-head">
      <p class="label">Admin / Control room</p>
      <h1 class="page-title display-title" tabindex="-1" data-title>Kitchen <em>admin</em></h1>
      <p>Manage tags and accounts. To feature a recipe on the home page, open it and choose More → Feature recipe.</p>
    </div>
    <div class="stats">
      ${stat('Users', stats.users)}${stat('Recipes', stats.recipes, true)}${stat('Uploaded photos', stats.withPhotos)}
      ${stat('Featured', stats.featured)}${stat('Favorites', stats.favorites)}${stat('Collections', stats.collections)}
    </div>

    <div class="tabs" data-tabs>
      ${tabsMarkup('adm', [{ id: 'tags', label: 'Tags', count: tagList.length }, { id: 'users', label: 'Users', count: users.length }], 'Admin sections')}

      <section class="tab-panel" id="adm-panel-tags" role="tabpanel" aria-labelledby="adm-tab-tags" tabindex="0">
        <div class="panel" data-shake>
          <form class="inline-form" novalidate data-add-tag>
            <div class="field">
              <label for="new-tag" class="visually-hidden">New tag name</label>
              <input id="new-tag" name="name" type="text" maxlength="24" placeholder="New tag, e.g. Spicy" autocomplete="off" aria-describedby="new-tag-error">
              <p class="field-error" id="new-tag-error"></p>
            </div>
            <button class="btn btn--red" type="submit">Add tag</button>
          </form>
          <ul class="tag-admin" data-tag-list></ul>
        </div>
      </section>

      <section class="tab-panel" id="adm-panel-users" role="tabpanel" aria-labelledby="adm-tab-users" tabindex="0" hidden>
        <div class="panel">
          <div class="table-wrap">
            <table class="table">
              <thead><tr><th scope="col">User</th><th scope="col" class="num">Recipes</th><th scope="col">Role</th><th scope="col"><span class="visually-hidden">Actions</span></th></tr></thead>
              <tbody>
                ${users.map((u) => html`<tr data-user="${u.id}">
                  <td><div class="user-cell"><span class="avatar" aria-hidden="true">${initials(u.displayName)}</span>
                    <div><strong>${u.displayName}</strong><small>@${u.username}, joined ${formatDate(u.createdAt)}</small></div></div></td>
                  <td class="num">${u.recipeCount}</td>
                  <td>${u.id === session.user.id
                    ? html`<span class="badge badge--admin">admin (you)</span>`
                    : html`<label class="visually-hidden" for="role-${u.id}">Role for ${u.username}</label>
                      <select id="role-${u.id}" data-role>
                        <option value="user" ${u.role === 'user' ? html`selected` : ''}>user</option>
                        <option value="admin" ${u.role === 'admin' ? html`selected` : ''}>admin</option>
                      </select>`}</td>
                  <td>${u.id === session.user.id ? '' : html`<button type="button" class="btn btn--danger btn--sm" data-delete-user aria-label="Delete ${u.username}">Delete</button>`}</td>
                </tr>`)}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  </div>`);

  splitWords($('[data-title]', main), { delay: 60 }).classList.add('is-in');
  const tabs = initTabs($('[data-tabs]', main));

  // ---- Tags ----
  const list = $('[data-tag-list]', main);
  const tagCount = $('#adm-tab-tags .tab__count', main);
  const tagRow = (t) => html`<li data-flip="t${t.id}" data-tag="${t.id}">
      <span class="tag-admin__name">${t.name}</span>
      <span class="tag-admin__count">${t.recipeCount} ${t.recipeCount === 1 ? 'recipe' : 'recipes'}</span>
      <button type="button" class="btn btn--ghost btn--sm" data-rename>Rename</button>
      <button type="button" class="btn btn--danger btn--sm" data-delete-tag>Delete</button>
    </li>`;
  const drawTags = () => {
    paint(list, html`${tagList.map(tagRow)}`);
    if (tagCount) tagCount.textContent = tagList.length;
  };
  drawTags();
  const refreshTags = async () => { tagList = await tagStore.load(true); flip(list, drawTags); };

  const addForm = $('[data-add-tag]', main);
  addForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearFieldErrors(addForm);
    const name = addForm.elements.name.value.trim();
    if (name.length < 2) { showFieldErrors(addForm, { name: 'Tag names need at least 2 characters.' }); return; }
    const btn = addForm.querySelector('button');
    setBusy(btn, true);
    try {
      await api.createTag(name);
      addForm.reset();
      await refreshTags();
      succeed(btn, 'Added');
      toast(`Added tag ${name}.`);
    } catch (err) {
      setBusy(btn, false);
      showFieldErrors(addForm, err.fields, err.message);
    }
  });

  list.addEventListener('click', async (e) => {
    const li = e.target.closest('[data-tag]');
    if (!li) return;
    const id = Number(li.dataset.tag);
    const tag = tagList.find((t) => t.id === id);

    if (e.target.closest('[data-rename]')) {
      paint(li, html`<form class="inline-form" novalidate data-rename-form>
        <label class="visually-hidden" for="rename-${id}">New name for ${tag.name}</label>
        <input id="rename-${id}" name="name" value="${tag.name}" maxlength="24" autocomplete="off">
        <button class="btn btn--primary btn--sm" type="submit">Save</button>
        <button class="btn btn--ghost btn--sm" type="button" data-cancel>Cancel</button>
      </form>`);
      const input = $('input', li);
      input.focus();
      input.select();
      $('[data-cancel]', li).addEventListener('click', drawTags);
      $('form', li).addEventListener('submit', async (ev) => {
        ev.preventDefault();
        try {
          await api.renameTag(id, input.value.trim());
          await refreshTags();
          toast('Tag renamed.');
        } catch (err) {
          toast(err.fields?.name || err.message, { type: 'error' });
          input.focus();
        }
      });
      return;
    }

    if (e.target.closest('[data-delete-tag]')) {
      const ok = await confirmDialog({
        title: `Delete the ${tag.name} tag?`,
        message: `It will be removed from ${tag.recipeCount} ${tag.recipeCount === 1 ? 'recipe' : 'recipes'}. The recipes themselves stay.`,
        confirmLabel: 'Delete tag',
        danger: true,
      });
      if (!ok) return;
      try {
        await api.deleteTag(id);
        tagList = tagList.filter((t) => t.id !== id);
        await removeWithFlip(list, li);
        if (tagCount) tagCount.textContent = tagList.length;
        tagStore.invalidate();
        toast('Tag deleted.');
      } catch (err) { toast(err.message, { type: 'error' }); }
    }
  });

  // ---- Users ----
  const tbody = $('tbody', main);
  tbody.addEventListener('change', async (e) => {
    if (!e.target.matches('[data-role]')) return;
    const select = e.target;
    const row = select.closest('[data-user]');
    const previous = select.value === 'admin' ? 'user' : 'admin';
    select.disabled = true;
    try {
      await api.setRole(Number(row.dataset.user), select.value);
      toast(`Role changed to ${select.value}.`);
    } catch (err) {
      select.value = previous;
      toast(err.message, { type: 'error' });
    } finally { select.disabled = false; }
  });

  tbody.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-delete-user]');
    if (!btn) return;
    const row = btn.closest('[data-user]');
    const u = users.find((x) => x.id === Number(row.dataset.user));
    const ok = await confirmDialog({
      title: `Delete ${u.username}?`,
      message: `This deletes ${u.displayName}'s account and the ${u.recipeCount} ${u.recipeCount === 1 ? 'recipe' : 'recipes'} they added. This can't be undone.`,
      confirmLabel: 'Delete user',
      danger: true,
    });
    if (!ok) return;
    setBusy(btn, true);
    try {
      await api.deleteUser(u.id);
      row.remove();
      toast('User deleted.');
    } catch (err) { setBusy(btn, false); toast(err.message, { type: 'error' }); }
  });

  return () => tabs.destroy();
}
