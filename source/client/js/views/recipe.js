// Recipe detail: cook time beside the photo, ingredient
// checklist (dark panel), numbered steps that tick off, the cook's note as a
// comment bubble, and actions (save, collection, edit, delete, feature,
// keep-screen-on, print).
import { $, html, render as paint, icons, btnIcon, formatDate, initials, pad2, toast, confirmDialog, setBusy } from '../dom.js';
import { api } from '../api.js';
import { progressFor, saveProgress, forgetProgress } from '../journey.mjs';
import { session } from '../state.js';
import { bindCardMotion, toggleFavorite } from '../components/card.js';
import { recipeMedia } from '../components/recipeMedia.js';
import { openCollectionPicker } from '../components/collectionPicker.js';
import { splitWords } from '../motion.js';
import { notFoundView } from './notFound.js';

// "1. Chop onions" / "2) Fry" -> strip numbering the user typed themselves.
const cleanStep = (line) => line.replace(/^\s*(?:step\s*)?\d+\s*[.):-]\s*/i, '').trim();
const cleanIngredient = (line) => line.replace(/^\s*[-*•]\s*/, '').trim();

function ingredientsMarkup(text) {
  // Lines ending in ":" become group headings ("For the sauce:")
  const groups = [];
  let current = { heading: null, items: [] };
  for (const rawLine of text.split('\n')) {
    const line = cleanIngredient(rawLine);
    if (!line) continue;
    if (line.endsWith(':') && line.length <= 60) {
      if (current.heading || current.items.length) groups.push(current);
      current = { heading: line.slice(0, -1), items: [] };
    } else current.items.push(line);
  }
  groups.push(current);
  let n = 0;
  return html`${groups.map((g) => html`
    ${g.heading ? html`<h3>${g.heading}</h3>` : ''}
    <ul>${g.items.map((item) => html`<li><label class="check"><input type="checkbox" id="ing-${n++}"><span>${item}</span></label></li>`)}</ul>`)}`;
}

function bigTime(mins) {
  return mins >= 120 && mins % 60 === 0
    ? { n: String(mins / 60), unit: 'hrs' }
    : { n: String(mins), unit: 'min' };
}

const skeleton = () => html`<div class="wrap page" aria-busy="true">
  <div class="skeleton skeleton--line skeleton--w30"></div>
  <div class="recipe-top">
    <div class="recipe-top__text">
      <div class="skeleton skeleton--line skeleton--w40"></div>
      <div class="skeleton skeleton--title"></div>
      <div class="skeleton skeleton--title skeleton--w60"></div>
      <div class="skeleton skeleton--line skeleton--w50"></div>
    </div>
    <div class="skeleton skeleton--hero"></div>
  </div>
</div>`;

export async function render({ main, params, navigate, signal }) {
  const skelTimer = setTimeout(() => paint(main, skeleton()), 100);
  let recipe;
  try {
    ({ recipe } = await api.recipe(params.id));
  } catch (err) {
    clearTimeout(skelTimer);
    if (err.status === 404) forgetProgress(session.user, params.id);
    if (err.status === 404) return notFoundView(main, 'That recipe doesn’t exist, or it was deleted.');
    throw err;
  }
  clearTimeout(skelTimer);
  document.title = `${recipe.title} · DishMark`;

  const steps = recipe.instructions.split('\n').map(cleanStep).filter(Boolean);
  const isAdmin = session.isAdmin;
  const canWake = 'wakeLock' in navigator;
  const time = bigTime(recipe.cookTimeMins);

  paint(main, html`
    <div class="wrap page">
      <div class="page-nav">
        <a class="back-link" href="/" data-back>${icons.back}All recipes</a>
        <span class="label">Recipe / ${pad2(recipe.id)}</span>
      </div>

      <article>
        <header class="recipe-top">
          <div class="recipe-top__text">
            <p class="label">${recipe.isFeatured ? html`<span class="label__flag">${icons.star}Featured</span> / ` : ''}${recipe.cookTimeMins} min / Serves ${recipe.servings}</p>
            <h1 class="page-title recipe-title" tabindex="-1" data-title>${recipe.title}</h1>
            <p class="byline">by <em>${recipe.author.displayName}</em>, ${formatDate(recipe.createdAt)}${recipe.favoriteCount ? html`. Saved by ${recipe.favoriteCount} ${recipe.favoriteCount === 1 ? 'cook' : 'cooks'}` : ''}</p>
            ${recipe.tags.length ? html`<ul class="tag-list" aria-label="Tags">${recipe.tags.map((t) => html`<li><a class="chip" href="/?tag=${t.id}">${t.name}</a></li>`)}</ul>` : ''}

            <div class="action-row">
              <button type="button" class="btn btn--secondary fav-btn" data-fav aria-pressed="${recipe.isFavorite}">
                ${icons.saveMorph}<span data-label>${recipe.isFavorite ? 'Saved' : 'Save recipe'}</span>
              </button>
              <details class="recipe-actions">
                <summary class="btn btn--secondary">More ${icons.chevronDown}</summary>
                <div class="dropdown__menu">
                  ${session.isLoggedIn ? html`<button type="button" class="dropdown__item" data-collect>${icons.folder}Add to collection</button>` : ''}
                  ${canWake ? html`<button type="button" class="dropdown__item" data-wake aria-pressed="false">Keep screen on</button>` : ''}
                  <button type="button" class="dropdown__item" data-print>Print recipe</button>
                  ${recipe.canEdit ? html`<a class="dropdown__item" href="/recipes/${recipe.id}/edit">Edit recipe</a>` : ''}
                  ${isAdmin ? html`<button type="button" class="dropdown__item" data-feature aria-pressed="${recipe.isFeatured}">${recipe.isFeatured ? 'Remove from featured' : 'Feature recipe'}</button>` : ''}
                  ${recipe.canEdit ? html`<button type="button" class="dropdown__item dropdown__item--danger" data-delete>Delete recipe</button>` : ''}
                </div>
              </details>
            </div>
          </div>

          <div class="recipe-art">
            <div class="recipe-art__frame">
              <div class="recipe-art__media" data-vt-media="${recipe.id}">
                ${recipeMedia(recipe, { full: true, eager: true })}
              </div>
            </div>
            <span class="recipe-art__num" aria-hidden="true" data-digits="${time.n.length}">${time.n}<small>${time.unit}</small></span>
          </div>
        </header>

        <div class="recipe-body">
          <section class="ingredients" aria-labelledby="ing-title" data-surface="dark">
            <div class="ingredients__head">
              <h2 id="ing-title">Ingredients</h2>
              <p class="label" data-ing-count>Tick as you go</p>
            </div>
            ${ingredientsMarkup(recipe.ingredients)}
          </section>

          <section class="method" aria-labelledby="method-title">
            <div class="method__head">
              <h2 id="method-title">Method</h2>
              <p class="label">${pad2(steps.length)} ${steps.length === 1 ? 'step' : 'steps'}</p>
            </div>
            <div data-progress hidden>
              <p data-step-count aria-live="polite"></p>
              <div class="action-row">
                <button class="btn btn--primary" data-finish>Finish cooking</button>
                <button class="btn btn--secondary" data-reset>Reset progress</button>
              </div>
            </div>
            <ol class="steps">
              ${steps.map((s, i) => html`<li class="step" role="checkbox" aria-checked="false" tabindex="0">
                <span class="step__num" aria-hidden="true"><span>${pad2(i + 1)}</span><svg viewBox="0 0 24 24" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>
                <span class="step__text">${s}</span></li>`)}
            </ol>
            <p class="step-hint">Tap a step to mark it done.</p>

            ${recipe.sidenote ? html`<aside class="note" aria-labelledby="note-title">
              <span class="note__pin" aria-hidden="true">${initials(recipe.author.displayName)}</span>
              <div class="note__body">
                <p class="note__head"><strong id="note-title">Cook's note</strong><span>${recipe.author.displayName}</span></p>
                <p class="note__text">${recipe.sidenote}</p>
              </div>
            </aside>` : ''}

            ${steps.length ? html`<div class="method__end">
              <p>That's it. Enjoy your ${recipe.title.toLowerCase()}.</p>
              <a class="btn btn--primary" href="/" data-back>Find another recipe${btnIcon('arrow')}</a>
            </div>` : ''}
          </section>
        </div>
      </article>
    </div>`);

  bindCardMotion(main, signal);
  const title = splitWords($('[data-title]', main), { delay: 80 });
  title.classList.add('is-in');

  // ---- Ingredient progress ----
  const ingBoxes = [...main.querySelectorAll('.ingredients input[type="checkbox"]')];
  const ingCount = $('[data-ing-count]', main);
  const stepBoxes = [...main.querySelectorAll('.step')];
  const owner = session.user;
  const saved = progressFor(owner, recipe);
  ingBoxes.forEach((box, i) => { box.checked = saved?.ingredients.includes(i) ?? false; });
  stepBoxes.forEach((box, i) => box.setAttribute('aria-checked', String(saved?.steps.includes(i) ?? false)));
  function updateProgress(persist) {
    const ingredients = ingBoxes.flatMap((box, i) => box.checked ? [i] : []);
    const completed = stepBoxes.flatMap((box, i) => box.getAttribute('aria-checked') === 'true' ? [i] : []);
    if (persist) saveProgress(owner, recipe, ingredients, completed);
    $('[data-progress]', main).hidden = !(ingredients.length || completed.length);
    $('[data-step-count]', main).textContent = `${completed.length} of ${stepBoxes.length} steps complete`;
    const done = ingBoxes.filter((b) => b.checked).length;
    ingCount.textContent = done ? `${done} of ${ingBoxes.length} ready` : 'Tick as you go';
  }
  updateProgress(false);
  function clearProgress() {
    ingBoxes.forEach(box => { box.checked = false; });
    stepBoxes.forEach(box => box.setAttribute('aria-checked', 'false'));
    updateProgress(true);
  }
  $('[data-reset]', main).onclick = async () => {
    if (await confirmDialog({ title: 'Reset cooking progress?', message: 'Clear the ingredients and steps checked for this recipe?', confirmLabel: 'Reset progress' })) clearProgress();
  };
  $('[data-finish]', main).onclick = () => { clearProgress(); toast('Finished cooking. Enjoy your meal!'); };
  main.addEventListener('change', (e) => {
    if (!e.target.closest('.ingredients')) return;
    updateProgress(true);
    if (ingBoxes.every(box => box.checked)) toast('Everything is ready. Time to cook.');
  });

  // ---- Step toggling (click, Enter or Space) ----
  const toggleStep = (el) => {
    el.setAttribute('aria-checked', String(el.getAttribute('aria-checked') !== 'true'));
    updateProgress(true);
  };
  main.addEventListener('click', (e) => { const s = e.target.closest('.step'); if (s) toggleStep(s); });
  main.addEventListener('keydown', (e) => {
    const s = e.target.closest('.step');
    if (s && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggleStep(s); }
  });

  const actions = $('.recipe-actions', main);
  actions.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && actions.open) {
      e.preventDefault();
      actions.open = false;
      $('summary', actions).focus();
    }
  });
  actions.addEventListener('focusout', (e) => {
    if (e.relatedTarget && !actions.contains(e.relatedTarget) && !e.relatedTarget.closest('dialog')) actions.open = false;
  });
  main.addEventListener('pointerdown', (e) => {
    if (actions.open && !actions.contains(e.target)) actions.open = false;
  });

  // ---- Favorite ----
  $('[data-fav]', main).addEventListener('click', async (e) => {
    const result = await toggleFavorite(e.currentTarget, recipe.id, recipe.title);
    if (result !== null) recipe.isFavorite = result;
  });

  // ---- Collections ----
  $('[data-collect]', main)?.addEventListener('click', () => {
    openCollectionPicker(recipe, { onChange: (ids) => { recipe.inCollections = ids; } });
  });

  // ---- Delete ----
  $('[data-delete]', main)?.addEventListener('click', async (e) => {
    const ok = await confirmDialog({
      title: 'Delete this recipe?',
      message: `“${recipe.title}” will be removed for everyone, including from favorites and collections. This can't be undone.`,
      confirmLabel: 'Delete recipe',
      danger: true,
    });
    if (!ok) return;
    const btn = e.target.closest('button');
    setBusy(btn, true);
    try {
      await api.deleteRecipe(recipe.id);
      toast('Recipe deleted.');
      navigate('/?view=mine');
    } catch (err) {
      setBusy(btn, false);
      toast(err.message, { type: 'error' });
    }
  });

  // ---- Feature (admin) ----
  $('[data-feature]', main)?.addEventListener('click', async (e) => {
    const btn = e.target.closest('button');
    setBusy(btn, true);
    try {
      const { recipe: card } = await api.setFeatured(recipe.id, !recipe.isFeatured);
      toast(card.isFeatured ? 'Recipe featured on the home page.' : 'Recipe no longer featured.');
      navigate(location.pathname, { replace: true });
    } catch (err) {
      setBusy(btn, false);
      toast(err.message, { type: 'error' });
    }
  });

  // ---- Print ----
  $('[data-print]', main).addEventListener('click', () => window.print());

  // ---- Keep screen awake while cooking ----
  let wakeLock = null;
  const wakeBtn = $('[data-wake]', main);
  const setWakeUi = (on) => {
    if (!wakeBtn) return;
    wakeBtn.setAttribute('aria-pressed', String(on));
    wakeBtn.textContent = on ? 'Screen stays on' : 'Keep screen on';
  };
  const releaseWake = async () => {
    if (wakeLock) { try { await wakeLock.release(); } catch { /* already released */ } wakeLock = null; }
    setWakeUi(false);
  };
  wakeBtn?.addEventListener('click', async () => {
    if (wakeLock) { await releaseWake(); toast('Screen can sleep again.', { type: 'info' }); return; }
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; setWakeUi(false); });
      setWakeUi(true);
      toast('Your screen will stay on while this recipe is open.');
    } catch {
      toast('This browser could not keep the screen on.', { type: 'error' });
    }
  });

  return () => { releaseWake(); };
}
