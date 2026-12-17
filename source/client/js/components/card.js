// Recipe cards, pointer feedback and shared favorite (ribbon) behaviour.
import { html, ribbonSvg, formatMinutes, toast } from '../dom.js';
import { api } from '../api.js';
import { session } from '../state.js';
import { rememberSave } from '../journey.mjs';
import { navigate } from '../router.js';
import { burst, clamp } from '../motion.js';
import { refreshTooltip } from './tooltip.js';
import { recipeMedia } from './recipeMedia.js';

const metaLine = (r) => `${formatMinutes(r.cookTimeMins).toUpperCase()} / SERVES ${r.servings}`;

export function recipeCard(r, { action } = {}) {
  const tags = r.tags.map((t) => t.name).join(', ');
  const preview = r.ingredientsPreview || [];
  return html`<li data-flip="r${r.id}" data-anchor="r${r.id}">
    <article class="card" data-recipe-id="${r.id}" data-vt-scope>
      <div class="card__media" data-vt-media="${r.id}">
        ${recipeMedia(r)}
        ${preview.length ? html`<div class="card__reveal" aria-hidden="true">
          <p class="card__reveal-label">You'll need</p>
          <ul>${preview.map((p) => html`<li>${p}</li>`)}</ul>
        </div>` : ''}
      </div>
      ${r.isFeatured ? html`<span class="card__featured">Featured</span>` : ''}
      ${favoriteRibbon(r)}
      <div class="card__body">
        <h2 class="card__title"><a class="card__link" href="/recipes/${r.id}" draggable="false">${r.title}</a></h2>
        <p class="card__meta">${metaLine(r)}</p>
        ${tags ? html`<p class="card__tags">${tags}</p>` : ''}
      </div>
      ${action || ''}
    </article>
  </li>`;
}

function ribbonLabels(r, on) {
  return {
    aria: on ? `Remove ${r.title || 'recipe'} from favorites` : `Save ${r.title || 'recipe'} to favorites`,
    tip: on ? 'Saved. Click to remove' : 'Save to favorites',
  };
}

function favoriteRibbon(r) {
  const l = ribbonLabels(r, r.isFavorite);
  return html`<button type="button" class="ribbon" data-favorite="${r.id}" aria-pressed="${r.isFavorite}"
    aria-label="${l.aria}" data-tooltip="${l.tip}">${ribbonSvg}</button>`;
}

export const loadingCards = (n = 6) =>
  html`${Array.from({ length: n }, () => html`<li><div class="skeleton skeleton--card"><span></span><span></span><span></span></div></li>`)}`;

// Delegate to the view so newly filtered cards and appended pages work too.
export function bindCardMotion(main, signal) {
  const enabled = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  let active, frame, x, y;

  function reset() {
    cancelAnimationFrame(frame);
    frame = 0;
    active?.style.removeProperty('transform');
    active = null;
  }

  function update() {
    frame = 0;
    if (!active?.isConnected) return reset();
    // The grid cell stays level as the card tilts.
    const box = active.parentElement.getBoundingClientRect();
    const dx = clamp((x - box.left) / box.width, 0, 1) - .5;
    const dy = clamp((y - box.top) / box.height, 0, 1) - .5;
    active.style.transform = `rotateX(${-4 * dy}deg) rotateY(${5 * dx}deg)`;
  }

  main.addEventListener('pointermove', (event) => {
    if (!enabled.matches || event.pointerType !== 'mouse' || event.buttons) return;
    const card = event.target.closest('button, .card__actions') ? null :
      event.target.closest('.card, .collection-tile, .recipe-art__media');
    if (active !== card) reset();
    if (!card) return;
    active = card;
    x = event.clientX;
    y = event.clientY;
    if (!frame) frame = requestAnimationFrame(update);
  }, { signal });
  for (const type of ['pointerleave', 'pointerdown', 'pointercancel']) {
    main.addEventListener(type, reset, { signal });
  }
  for (const type of ['scroll', 'resize', 'blur', 'keydown']) {
    window.addEventListener(type, reset, { signal });
  }
  enabled.addEventListener('change', reset, { signal });
  signal.addEventListener('abort', reset, { once: true });
  return reset;
}

// Toggles a favorite with an optimistic UI update. Returns the new state, or
// null if nothing changed (guest, or the request failed and was rolled back).
export async function toggleFavorite(button, recipeId, title) {
  if (!session.isLoggedIn) {
    const next = location.pathname + location.search + location.hash;
    rememberSave(recipeId, next);
    navigate('/login?next=' + encodeURIComponent(next));
    return null;
  }
  const was = button.getAttribute('aria-pressed') === 'true';
  const next = !was;
  applyState(button, next, title);
  if (next) {
    const r = button.getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height * 0.6);
  }
  try {
    await (next ? api.favorite(recipeId) : api.unfavorite(recipeId));
    toast(next ? 'Saved to favorites.' : 'Removed from favorites.', { type: next ? 'success' : 'info' });
    return next;
  } catch (err) {
    applyState(button, was, title);
    toast(err.message, { type: 'error' });
    return null;
  }
}

function applyState(button, on, title) {
  button.setAttribute('aria-pressed', String(on));
  const l = ribbonLabels({ title }, on);
  if (button.classList.contains('ribbon')) {
    button.setAttribute('aria-label', l.aria);
    button.dataset.tooltip = l.tip;
    refreshTooltip(button);
    if (on) {
      button.classList.remove('is-dropping');
      void button.offsetWidth; // restart the animation
      button.classList.add('is-dropping');
    }
  } else {
    const text = button.querySelector('[data-label]');
    if (text) text.textContent = on ? 'Saved' : 'Save recipe';
  }
}

// Event delegation for every ribbon inside a container.
// onChange(recipeId, isFavorite, cardElement) lets a view react (e.g. remove the
// card from the Favorites view).
export function bindFavoriteToggles(container, onChange) {
  const handler = async (e) => {
    const btn = e.target.closest('[data-favorite]');
    if (!btn || !container.contains(btn)) return;
    e.preventDefault();
    const id = Number(btn.dataset.favorite);
    const card = btn.closest('.card');
    const title = card?.querySelector('.card__link')?.textContent || 'recipe';
    const result = await toggleFavorite(btn, id, title);
    if (result !== null && onChange) onChange(id, result, card);
  };
  container.addEventListener('click', handler);
  return () => container.removeEventListener('click', handler);
}
