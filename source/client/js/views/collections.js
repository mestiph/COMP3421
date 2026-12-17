// Collections list (/collections) and a single collection (/collections/:id).
import { $, html, render as paint, icons, btnIcon, plural, pad2, toast, openModal, confirmDialog, showFieldErrors, clearFieldErrors, setBusy } from '../dom.js';
import { api } from '../api.js';
import { recipeCard, loadingCards, bindCardMotion, bindFavoriteToggles } from '../components/card.js';
import { removeWithFlip, splitWords, succeed } from '../motion.js';
import { notFoundView } from './notFound.js';

// Create / edit dialog shared by both views. Resolves with the saved collection.
function collectionDialog(existing = null) {
  return new Promise((resolve) => {
    let saved = null;
    const { dialog, close } = openModal({
      title: existing ? 'Edit collection' : 'New collection',
      labelledBy: 'collection-dialog-title',
      onClose: () => resolve(saved),
      body: html`<form class="form" novalidate data-shake>
        <p class="form-alert" role="alert"></p>
        <div class="field">
          <label for="c-name">Name</label>
          <input id="c-name" name="name" type="text" required maxlength="60" value="${existing ? existing.name : ''}" aria-describedby="c-name-error" autocomplete="off">
          <p class="field-error" id="c-name-error"></p>
        </div>
        <div class="field">
          <label for="c-description">Description (optional)</label>
          <textarea id="c-description" name="description" maxlength="300" rows="3" aria-describedby="c-description-error">${existing ? existing.description : ''}</textarea>
          <p class="field-error" id="c-description-error"></p>
        </div>
        <div class="form-actions form-actions--end">
          <button type="button" class="btn btn--ghost" data-close>Cancel</button>
          <button type="submit" class="btn btn--primary">${existing ? 'Save changes' : 'Create collection'}</button>
        </div>
      </form>`,
    });
    const form = $('form', dialog);
    form.elements.name.focus();
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearFieldErrors(form);
      const body = { name: form.elements.name.value.trim(), description: form.elements.description.value.trim() };
      if (!body.name) { showFieldErrors(form, { name: 'Give the collection a name.' }); return; }
      const btn = form.querySelector('[type="submit"]');
      setBusy(btn, true);
      try {
        ({ collection: saved } = existing ? await api.updateCollection(existing.id, body) : await api.createCollection(body));
        await succeed(btn, existing ? 'Saved' : 'Created', { hold: 500, restore: false });
        close();
      } catch (err) {
        setBusy(btn, false);
        showFieldErrors(form, err.fields, err.message);
      }
    });
  });
}

const tile = (c, i) => html`<li data-flip="c${c.id}">
  <article class="collection-tile">
    ${c.covers.length
      ? html`<div class="mosaic" aria-hidden="true">${[0, 1, 2].map((k) => html`<div>${c.covers[k] ? html`<img src="${c.covers[k]}" alt="" loading="lazy" draggable="false">` : ''}</div>`)}</div>`
      : html`<div class="mosaic mosaic--empty" aria-hidden="true"><span class="mosaic__num">${pad2(i + 1)}</span></div>`}
    <div class="collection-tile__body">
      <p class="label">${pad2(i + 1)} / ${plural(c.recipeCount, 'recipe')}</p>
      <h2><a href="/collections/${c.id}" draggable="false">${c.name}</a></h2>
      ${c.description ? html`<p>${c.description}</p>` : ''}
    </div>
  </article>
</li>`;

const emptyBox = (title, text, action) => html`<li class="empty"><h2>${title}</h2><p>${text}</p>${action}</li>`;

export async function renderList({ main, navigate, signal }) {
  bindCardMotion(main, signal);
  paint(main, html`<div class="wrap page">
    <div class="page-head page-head--row">
      <div>
        <p class="label">Your / Collections</p>
        <h1 class="page-title display-title" tabindex="-1" data-title>Collections</h1>
        <p>Group recipes your way: weeknight dinners, party food, things to try. Only you can see your collections.</p>
      </div>
      <button type="button" class="btn btn--red" data-new>New collection${btnIcon('folder', 'lift')}</button>
    </div>
    <ul class="collection-grid" data-list aria-busy="true">${loadingCards(3)}</ul>
  </div>`);
  splitWords($('[data-title]', main), { delay: 60 }).classList.add('is-in');

  const list = $('[data-list]', main);
  const { collections } = await api.collections();
  list.setAttribute('aria-busy', 'false');
  paint(list, collections.length ? html`${collections.map(tile)}` : emptyBox(
    'No collections yet',
    'Create one here, or use “Add to collection” on any recipe page.',
    html`<button type="button" class="btn btn--primary" data-new>Create a collection${btnIcon('folder', 'lift')}</button>`,
  ));

  main.addEventListener('click', async (e) => {
    if (!e.target.closest('[data-new]')) return;
    const created = await collectionDialog();
    if (created) { toast(`Created ${created.name}.`); navigate(`/collections/${created.id}`); }
  });
}

export async function renderDetail({ main, params, navigate, signal }) {
  bindCardMotion(main, signal);
  let collection;
  try {
    ({ collection } = await api.collection(params.id));
  } catch (err) {
    if (err.status === 404) return notFoundView(main, 'That collection doesn’t exist, or it isn’t yours.');
    throw err;
  }
  document.title = `${collection.name} · DishMark`;

  const removeBtn = (r) => html`<div class="card__actions">
    <button type="button" class="btn btn--ghost btn--sm" data-remove="${r.id}" aria-label="Remove ${r.title} from this collection">${icons.close}Remove</button>
  </div>`;

  const emptyState = () => emptyBox('This collection is empty', 'Open any recipe and choose “Add to collection” to put it here.',
    html`<a class="btn btn--primary" href="/">Browse recipes${btnIcon('arrow')}</a>`);

  const draw = () => {
    paint(main, html`<div class="wrap page">
      <div class="page-nav">
        <a class="back-link" href="/collections" data-back>${icons.back}All collections</a>
        <span class="label">Collection / ${pad2(collection.id)}</span>
      </div>
      <div class="page-head page-head--row">
        <div>
          <h1 class="page-title display-title" tabindex="-1" data-title>${collection.name}</h1>
          ${collection.description ? html`<p>${collection.description}</p>` : ''}
          <p class="label" data-count>${plural(collection.recipes.length, 'recipe')}</p>
        </div>
        <div class="action-row">
          <button type="button" class="btn btn--secondary" data-edit>${icons.edit}Edit</button>
          <button type="button" class="icon-btn icon-btn--outline icon-btn--danger" data-delete aria-label="Delete collection" data-tooltip="Delete collection">${icons.trash}</button>
        </div>
      </div>
      <ul class="card-grid" data-grid>
        ${collection.recipes.length ? collection.recipes.map((r) => recipeCard(r, { action: removeBtn(r) })) : emptyState()}
      </ul>
    </div>`);
    splitWords($('[data-title]', main), { delay: 60 }).classList.add('is-in');
  };

  draw();
  bindFavoriteToggles(main);

  main.addEventListener('click', async (e) => {
    const rm = e.target.closest('[data-remove]');
    if (rm) {
      const recipeId = Number(rm.dataset.remove);
      setBusy(rm, true);
      try {
        await api.removeFromCollection(collection.id, recipeId);
        collection.recipes = collection.recipes.filter((r) => r.id !== recipeId);
        const grid = $('[data-grid]', main);
        await removeWithFlip(grid, rm.closest('li'));
        $('[data-count]', main).textContent = plural(collection.recipes.length, 'recipe');
        if (!collection.recipes.length) paint(grid, emptyState());
        toast('Removed from this collection.');
      } catch (err) {
        setBusy(rm, false);
        toast(err.message, { type: 'error' });
      }
      return;
    }
    if (e.target.closest('[data-edit]')) {
      const updated = await collectionDialog(collection);
      if (updated) {
        Object.assign(collection, { name: updated.name, description: updated.description });
        document.title = `${collection.name} · DishMark`;
        draw();
        toast('Collection updated.');
      }
      return;
    }
    if (e.target.closest('[data-delete]')) {
      const ok = await confirmDialog({
        title: 'Delete this collection?',
        message: `“${collection.name}” will be deleted. The recipes in it stay in DishMark.`,
        confirmLabel: 'Delete collection',
        danger: true,
      });
      if (!ok) return;
      try {
        await api.deleteCollection(collection.id);
        toast('Collection deleted.');
        navigate('/collections');
      } catch (err) {
        toast(err.message, { type: 'error' });
      }
    }
  });
}
