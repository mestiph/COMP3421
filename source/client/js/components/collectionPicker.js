// "Add to collection" dialog: tick/untick the user's collections, or create a
// new one inline. Each change is saved immediately and confirmed in a status
// line inside the dialog (a toast here would sit on top of the Done button).
import { $, html, render, openModal, toast, setBusy } from '../dom.js';
import { api } from '../api.js';

export async function openCollectionPicker(recipe, { onChange } = {}) {
  let collections;
  try {
    ({ collections } = await api.collections());
  } catch (err) {
    toast(err.message, { type: 'error' });
    return;
  }
  const inSet = new Set(recipe.inCollections || []);

  const listItems = () => collections.length
    ? html`${collections.map((c) => html`<li><label class="check">
        <input type="checkbox" value="${c.id}" ${inSet.has(c.id) ? html`checked` : ''}>
        <span>${c.name}</span></label></li>`)}`
    : html`<li><p>You don't have any collections yet. Name one below to start.</p></li>`;

  const { dialog } = openModal({
    title: 'Save to a collection',
    labelledBy: 'picker-title',
    body: html`
      <ul class="picker-list" aria-label="Your collections">${listItems()}</ul>
      <form class="picker-new" novalidate>
        <label for="new-collection" class="visually-hidden">New collection name</label>
        <input id="new-collection" name="name" type="text" maxlength="60" placeholder="New collection name" autocomplete="off">
        <button class="btn btn--secondary" type="submit">Create</button>
      </form>
      <p class="picker-status" role="status" data-status></p>
      <div class="form-actions form-actions--end"><button type="button" class="btn btn--primary" data-close>Done</button></div>`,
    onClose: () => onChange && onChange([...inSet]),
  });

  const list = $('.picker-list', dialog);
  const status = $('[data-status]', dialog);
  const say = (text, isError = false) => {
    status.textContent = text;
    status.classList.toggle('is-error', isError);
    status.classList.remove('is-new');
    void status.offsetWidth; // restart the fade-in
    status.classList.add('is-new');
  };

  list.addEventListener('change', async (e) => {
    const box = e.target;
    const cid = Number(box.value);
    const name = box.closest('label').textContent.trim();
    box.disabled = true;
    try {
      if (box.checked) { await api.addToCollection(cid, recipe.id); inSet.add(cid); say(`Added to ${name}.`); }
      else { await api.removeFromCollection(cid, recipe.id); inSet.delete(cid); say(`Removed from ${name}.`); }
    } catch (err) {
      box.checked = !box.checked;
      say(err.message, true);
    } finally {
      box.disabled = false;
    }
  });

  const form = $('.picker-new', dialog);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = form.elements.name;
    const name = input.value.trim();
    if (!name) { input.focus(); say('Name the collection first.', true); return; }
    const btn = form.querySelector('button');
    setBusy(btn, true);
    try {
      const { collection } = await api.createCollection({ name, description: '' });
      await api.addToCollection(collection.id, recipe.id);
      collections = [collection, ...collections];
      inSet.add(collection.id);
      render(list, listItems());
      input.value = '';
      say(`Created ${collection.name} and added this recipe.`);
    } catch (err) {
      say(err.fields?.name || err.message, true);
      input.focus();
    } finally {
      setBusy(btn, false);
    }
  });
}
