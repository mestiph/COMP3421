// Create (/recipes/new) and edit (/recipes/:id/edit) recipe form.
// Client-side validation mirrors the server rules so mistakes are caught before
// submitting; the server still validates everything again.
import { $, $$, html, render as paint, icons, btnIcon, pad2, toast, showFieldErrors, clearFieldErrors, clearErrorsOnInput, setBusy } from '../dom.js';
import { api } from '../api.js';
import { tagStore } from '../state.js';
import { initAccordions } from '../components/accordion.js';
import { splitWords, reduceMotion, EASE } from '../motion.js';
import { notFoundView } from './notFound.js';

const MAX_MB = 8;
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const INGREDIENTS = { name: 'ingredients', title: 'Ingredients', item: 'Ingredient', limit: 5000, example: 'e.g. 2 eggs' };
const METHOD = { name: 'instructions', title: 'Method', item: 'Step', limit: 10000, example: 'e.g. Beat the eggs.' };

const field = (name, label, control, hint = '') => html`
  <div class="field">
    <label for="f-${name}">${label}</label>
    ${hint ? html`<p class="hint" id="f-${name}-hint">${hint}</p>` : ''}
    ${control}
    <p class="field-error" id="f-${name}-error"></p>
  </div>`;

const describedBy = (name, hint) => `${hint ? `f-${name}-hint ` : ''}f-${name}-error`;

function recipeRow({ name, item, example, limit }, value, index) {
  const label = `${item} ${index + 1}`;
  return html`<li class="recipe-entry">
    <span class="mono recipe-entry__number" aria-hidden="true">${pad2(index + 1)}</span>
    ${name === METHOD.name
      ? html`<textarea name="${name}" rows="2" maxlength="${limit}" placeholder="${example}" aria-label="${label}" aria-describedby="${describedBy(name, true)}">${value}</textarea>`
      : html`<input name="${name}" type="text" maxlength="${limit}" placeholder="${example}" value="${value}" aria-label="${label}" aria-describedby="${describedBy(name, true)}">`}
    <button type="button" class="icon-btn icon-btn--outline" data-remove-entry aria-label="Remove ${label}">${icons.close}</button>
  </li>`;
}

function recipeList(config, text) {
  const { name, title, item } = config;
  const lines = text.split(/\r\n?|\n/);
  return html`<fieldset class="field" data-field="${name}">
    <legend>${title}</legend>
    <p class="hint" id="f-${name}-hint">${name === INGREDIENTS.name
      ? 'Add ingredients one at a time. To start a group, enter a heading like “For the sauce:”.'
      : 'Add steps in cooking order. DishMark numbers them for you.'}</p>
    <ol class="recipe-entries" data-entries>${lines.map((line, index) => recipeRow(config, line, index))}</ol>
    <p class="field-error" id="f-${name}-error" aria-live="polite"></p>
    <button type="button" class="btn btn--secondary btn--sm recipe-entry-add" data-add-entry>${icons.plus}Add ${item.toLowerCase()}</button>
  </fieldset>`;
}

function wireRecipeList(form, config) {
  const fieldset = $(`[data-field="${config.name}"]`, form);
  const list = $('[data-entries]', fieldset);
  const control = (row) => $('input, textarea', row);
  const syncRows = () => {
    [...list.children].forEach((row, index) => {
      const label = `${config.item} ${index + 1}`;
      $('.recipe-entry__number', row).textContent = pad2(index + 1);
      control(row).setAttribute('aria-label', label);
      const remove = $('[data-remove-entry]', row);
      remove.setAttribute('aria-label', `Remove ${label}`);
      remove.hidden = list.children.length === 1;
    });
  };
  syncRows();
  fieldset.addEventListener('click', (e) => {
    if (e.target.closest('[data-add-entry]')) {
      const last = control(list.lastElementChild);
      if (!last.value.trim()) { last.focus(); return; }
      list.insertAdjacentHTML('beforeend', recipeRow(config, '', list.children.length).toString());
      syncRows();
      control(list.lastElementChild).focus();
    }
    const remove = e.target.closest('[data-remove-entry]');
    if (remove && list.children.length > 1) {
      const row = remove.closest('li');
      const next = control(row.nextElementSibling || row.previousElementSibling);
      row.remove();
      syncRows();
      next.dispatchEvent(new Event('input', { bubbles: true }));
      next.focus();
    }
  });
  fieldset.addEventListener('beforeinput', (e) => {
    if (e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph') e.preventDefault();
  });
  fieldset.addEventListener('paste', (e) => {
    if (!e.target.matches('input, textarea')) return;
    const text = e.clipboardData?.getData('text/plain');
    if (!text || !/[\r\n]/.test(text)) return;
    e.preventDefault();
    const input = e.target;
    const { selectionStart: start, selectionEnd: end, maxLength } = input;
    const available = maxLength - input.value.length + end - start;
    input.setRangeText(text.replace(/\s*[\r\n]+\s*/g, ' ').slice(0, Math.max(0, available)), start, end, 'end');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  fieldset.addEventListener('input', (e) => {
    if (/[\r\n]/.test(e.target.value)) e.target.value = e.target.value.replace(/[\r\n]+/g, ' ');
    $$('[aria-invalid]', fieldset).forEach(input => input.removeAttribute('aria-invalid'));
  });
}

const readEntries = (form, { name }) =>
  $$(`[name="${name}"]`, form).map(input => input.value.trimEnd()).join('\n').trim();

function photoError(file) {
  if (!file) return '';
  if (!TYPES.includes(file.type)) return 'Use a JPEG, PNG or WebP photo.';
  if (file.size > MAX_MB * 1024 * 1024) return `Photo is too large. The limit is ${MAX_MB} MB.`;
  return '';
}

function validateForm(form, file, ingredients, instructions) {
  const v = (n) => form.elements[n].value.trim();
  const errors = {};
  const title = v('title');
  if (!title) errors.title = 'Give the recipe a title.';
  else if (title.length < 2 || title.length > 100) errors.title = 'Title must be 2–100 characters.';

  const intCheck = (n, label, min, max) => {
    const raw = v(n);
    if (!raw) errors[n] = `${label} is required.`;
    else if (!/^\d+$/.test(raw) || +raw < min || +raw > max) errors[n] = `${label} must be a whole number from ${min} to ${max}.`;
  };
  intCheck('cookTime', 'Cook time', 1, 1440);
  intCheck('servings', 'Servings', 1, 100);

  if (!ingredients) errors.ingredients = 'List at least one ingredient.';
  else if (ingredients.length > INGREDIENTS.limit) errors.ingredients = 'Ingredients must be 5000 characters or fewer.';
  if (!instructions) errors.instructions = 'Add at least one step.';
  else if (instructions.length > METHOD.limit) errors.instructions = 'Instructions must be 10000 characters or fewer.';
  if (v('sidenote').length > 1000) errors.sidenote = 'Cook’s note must be 1000 characters or fewer.';
  if (form.querySelectorAll('input[name="tagIds"]:checked').length > 8) errors.tagIds = 'Pick up to 8 tags.';
  const imageError = photoError(file);
  if (imageError) errors.image = imageError;
  return errors;
}

const fmtSize = (b) => (b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`);

export async function render({ main, params, navigate }) {
  const editing = !!params.id;
  let recipe = null;
  const [tags] = await Promise.all([
    tagStore.load().catch(() => []),
    editing ? api.recipe(params.id).then((r) => { recipe = r.recipe; }).catch((err) => { if (err.status !== 404) throw err; }) : null,
  ]);

  if (editing && !recipe) return notFoundView(main, 'That recipe doesn’t exist, or it was deleted.');
  if (editing && !recipe.canEdit) {
    paint(main, html`<div class="wrap page"><div class="not-found">
      <p class="label">403 / Not yours</p>
      <h1 class="page-title" tabindex="-1">You can't edit this recipe</h1>
      <p>Only the person who added a recipe can change it.</p>
      <a class="btn btn--primary" href="/recipes/${recipe.id}">Back to the recipe${btnIcon('arrow')}</a></div></div>`);
    return;
  }
  if (editing) document.title = `Edit ${recipe.title} · DishMark`;

  const r = recipe || { title: '', cookTimeMins: '', servings: '', ingredients: '', instructions: '', sidenote: '', tags: [] };
  const selected = new Set(r.tags.map((t) => t.id));

  paint(main, html`
    <div class="wrap page">
      <div class="page-nav">
        <a class="back-link" href="${editing ? `/recipes/${r.id}` : '/'}" data-back>${icons.back}${editing ? 'Back to recipe' : 'All recipes'}</a>
        <span class="label">${editing ? `Edit / ${pad2(r.id)}` : 'New / Recipe'}</span>
      </div>
      <div class="page-head">
        <h1 class="page-title display-title" tabindex="-1" data-title>${editing ? html`Edit <em>recipe</em>` : html`New <em>recipe</em>`}</h1>
        ${editing ? '' : html`<p>Start with the title, cook time, and servings. Then add your ingredients and steps.</p>`}
      </div>

      <form class="editor" novalidate data-form>
        <div class="form-card form" data-shake>
          <p class="form-alert" role="alert" tabindex="-1"></p>
          ${field('title', 'Title', html`<input id="f-title" name="title" type="text" required maxlength="100" value="${r.title}" autocomplete="off" aria-describedby="${describedBy('title')}">`)}
          <div class="field-row">
            ${field('cookTime', 'Cook time (minutes)', html`<input id="f-cookTime" name="cookTime" type="number" inputmode="numeric" min="1" max="1440" step="1" required value="${r.cookTimeMins}" aria-describedby="${describedBy('cookTime')}">`)}
            ${field('servings', 'Servings', html`<input id="f-servings" name="servings" type="number" inputmode="numeric" min="1" max="100" step="1" required value="${r.servings}" aria-describedby="${describedBy('servings')}">`)}
          </div>
          ${recipeList(INGREDIENTS, r.ingredients)}
          ${recipeList(METHOD, r.instructions)}
          <details class="accordion" ${r.sidenote ? html`open` : ''}>
            <summary><span>Cook’s note <span class="accordion__hint">Optional</span></span><span class="acc-icon" aria-hidden="true"></span></summary>
            <div class="accordion__content">
              ${field('sidenote', 'Your note', html`<textarea id="f-sidenote" name="sidenote" maxlength="1000" rows="3" aria-describedby="${describedBy('sidenote', true)}">${r.sidenote}</textarea>`,
                'Tips, swaps, or what to serve it with. It shows next to the method.')}
            </div>
          </details>
        </div>

        <div class="editor__aside form">
          <div class="form-card form">
            <div class="field" data-field="image">
              <span class="label-text" id="photo-label">Photo (optional)</span>
              <label class="photo-drop" data-drop>
                <input type="file" name="image" accept="image/jpeg,image/png,image/webp" aria-labelledby="photo-label" aria-describedby="photo-hint f-image-error">
                ${r.imageUrl ? html`<img src="${r.imageUrl}" alt="Current photo of ${r.title}" data-preview>` : ''}
                <span class="photo-drop__prompt" ${r.imageUrl ? html`hidden` : ''}>
                  ${icons.camera}<strong>Choose or drop a photo</strong>
                  <span id="photo-hint">JPEG, PNG or WebP, up to ${MAX_MB} MB. Phone photos are resized automatically.</span>
                </span>
              </label>
              <div class="photo-meta" data-photo-meta ${r.imageUrl ? '' : html`hidden`}>
                <span data-photo-name>${r.imageUrl ? 'Current photo' : ''}</span>
                <button type="button" class="btn btn--ghost btn--sm" data-remove-photo>${icons.trash}Remove photo</button>
              </div>
              <p class="field-error" id="f-image-error"></p>
            </div>

            <fieldset class="field" data-field="tagIds">
              <legend>Tags</legend>
              ${tags.length ? html`<div class="tag-picker">${tags.map((t) => html`<label>
                  <input type="checkbox" name="tagIds" value="${t.id}" ${selected.has(t.id) ? html`checked` : ''}><span>${t.name}</span></label>`)}</div>`
                : html`<p class="hint">No tags available yet.</p>`}
              <p class="field-error"></p>
            </fieldset>
          </div>

          <div class="form-actions form-actions--end">
            <a class="btn btn--ghost" href="${editing ? `/recipes/${r.id}` : '/'}">Cancel</a>
            <button class="btn btn--red" type="submit">${editing ? 'Save changes' : 'Add recipe'}${editing ? btnIcon('arrow') : btnIcon('plus', 'grow')}</button>
          </div>
        </div>
      </form>
    </div>`);

  splitWords($('[data-title]', main), { delay: 60 }).classList.add('is-in');
  initAccordions(main);

  const form = $('[data-form]', main);
  wireRecipeList(form, INGREDIENTS);
  wireRecipeList(form, METHOD);
  const fileInput = form.elements.image;
  const drop = $('[data-drop]', main);
  const prompt = $('.photo-drop__prompt', main);
  const metaRow = $('[data-photo-meta]', main);
  const nameEl = $('[data-photo-name]', main);
  let file = null;
  let previewUrl = null;
  let removeImage = false;
  let dirty = false;

  // ---- Instant client-side preview with URL.createObjectURL ----
  function showPreview(src, alt) {
    let img = $('[data-preview]', drop);
    if (!img) { img = document.createElement('img'); img.dataset.preview = ''; drop.append(img); }
    img.src = src;
    img.alt = alt;
    prompt.hidden = true;
    metaRow.hidden = false;
    if (!reduceMotion()) {
      img.animate([{ clipPath: 'inset(0 100% 0 0)', transform: 'scale(1.08)' }, { clipPath: 'inset(0 0 0 0)', transform: 'none' }],
        { duration: 650, easing: EASE });
    }
  }
  function clearPreview() {
    $('[data-preview]', drop)?.remove();
    prompt.hidden = false;
    metaRow.hidden = true;
  }
  function revoke() { if (previewUrl) { URL.revokeObjectURL(previewUrl); previewUrl = null; } }

  fileInput.addEventListener('change', () => {
    const f = fileInput.files[0];
    const fieldEl = fileInput.closest('.field');
    fieldEl.classList.remove('has-error');
    $('.field-error', fieldEl).textContent = '';
    if (!f) return;
    const error = photoError(f);
    if (error) {
      showFieldErrors(form, { image: error });
      fileInput.value = '';
      return;
    }
    revoke();
    file = f;
    removeImage = false;
    previewUrl = URL.createObjectURL(f);
    showPreview(previewUrl, `Preview of the selected photo, ${f.name}`);
    nameEl.textContent = `${f.name} (${fmtSize(f.size)})`;
    dirty = true;
  });

  ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, () => drop.classList.add('is-dragover')));
  ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, () => drop.classList.remove('is-dragover')));

  $('[data-remove-photo]', main).addEventListener('click', () => {
    revoke();
    file = null;
    fileInput.value = '';
    removeImage = !!r.imageUrl;
    clearPreview();
    dirty = true;
    fileInput.focus();
  });

  clearErrorsOnInput(form);
  form.addEventListener('input', () => { dirty = true; });

  const beforeUnload = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
  window.addEventListener('beforeunload', beforeUnload);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearFieldErrors(form);
    const ingredients = readEntries(form, INGREDIENTS);
    const instructions = readEntries(form, METHOD);
    const errors = validateForm(form, file, ingredients, instructions);
    if (Object.keys(errors).length) { showFieldErrors(form, errors); return; }

    const fd = new FormData();
    ['title', 'cookTime', 'servings', 'sidenote'].forEach((n) => fd.append(n, form.elements[n].value));
    fd.append('ingredients', ingredients);
    fd.append('instructions', instructions);
    fd.append('tagIds', [...form.querySelectorAll('input[name="tagIds"]:checked')].map((i) => i.value).join(','));
    if (file) fd.append('image', file);
    if (editing && removeImage && !file) fd.append('removeImage', 'true');

    const btn = form.querySelector('button[type="submit"]');
    setBusy(btn, true);
    try {
      const { recipe: saved } = editing ? await api.updateRecipe(r.id, fd) : await api.createRecipe(fd);
      dirty = false;
      toast(editing ? 'Changes saved.' : 'Recipe added.');
      navigate(`/recipes/${saved.id}`);
    } catch (err) {
      setBusy(btn, false);
      if (err.status === 401) {
        toast('Your session ended. Log in again to save.', { type: 'error', action: { href: `/login?next=${encodeURIComponent(location.pathname)}`, label: 'Log in' } });
        return;
      }
      showFieldErrors(form, err.fields, err.message);
    }
  });

  return () => { revoke(); window.removeEventListener('beforeunload', beforeUnload); };
}
