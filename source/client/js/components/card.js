// Recipe card + index row markup, and the shared favorite (ribbon) behaviour.
import { html, ribbonSvg, formatMinutes, placeholder, pad2, toast } from '../dom.js';
import { api } from '../api.js';
import { session } from '../state.js';
import { burst } from '../motion.js';
import { refreshTooltip } from './tooltip.js';

const media = (r, { big = false } = {}) => (r.thumbUrl
  ? html`<img src="${big ? r.imageUrl : r.thumbUrl}" alt="Photo of ${r.title}" loading="lazy" decoding="async" width="640" height="480" draggable="false">`
  : placeholder(r));

const metaLine = (r) => `${formatMinutes(r.cookTimeMins).toUpperCase()} / SERVES ${r.servings}`;

export function recipeCard(r, { action } = {}) {
  const tags = r.tags.map((t) => t.name).join(', ');
  const preview = r.ingredientsPreview || [];
  return html`<li data-flip="r${r.id}" data-anchor="r${r.id}">
    <article class="card" data-recipe-id="${r.id}" data-tilt="7" data-vt-scope data-cursor="Open">
      <div class="card__media" data-vt-media="${r.id}">
        ${media(r)}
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
      <span class="card__glare" aria-hidden="true"></span>
      ${action || ''}
    </article>
  </li>`;
}

// Typographic list layout: hovering a row reveals a floating photo (gallery.js).
export function indexRow(r, i) {
  return html`<li data-flip="r${r.id}" data-anchor="r${r.id}">
    <a class="index-row" href="/recipes/${r.id}" data-recipe-id="${r.id}" data-vt-scope data-cursor="Open" draggable="false">
      <span class="index-row__num">${pad2(i + 1)}</span>
      <span class="index-row__title">${r.title}</span>
      <span class="index-row__tags">${r.tags.map((t) => t.name).join(', ')}</span>
      <span class="index-row__meta">${formatMinutes(r.cookTimeMins).toUpperCase()}</span>
      <span class="index-row__arrow" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="M7 17 17 7M8 7h9v9"/></svg></span>
    </a>
  </li>`;
}

export const previewMedia = (r) => media(r, { big: true });

function ribbonLabels(r, on) {
  return {
    aria: on ? `Remove ${r.title || 'recipe'} from favorites` : `Save ${r.title || 'recipe'} to favorites`,
    tip: on ? 'Saved. Click to remove' : 'Save to favorites',
    cursor: on ? 'Saved' : 'Save',
  };
}

function favoriteRibbon(r) {
  const l = ribbonLabels(r, r.isFavorite);
  return html`<button type="button" class="ribbon" data-favorite="${r.id}" aria-pressed="${r.isFavorite}"
    aria-label="${l.aria}" data-tooltip="${l.tip}" data-cursor="${l.cursor}">${ribbonSvg}</button>`;
}

export const loadingCards = (n = 6) =>
  html`${Array.from({ length: n }, () => html`<li><div class="skeleton skeleton--card"><span></span><span></span><span></span></div></li>`)}`;

// Toggles a favorite with an optimistic UI update. Returns the new state, or
// null if nothing changed (guest, or the request failed and was rolled back).
export async function toggleFavorite(button, recipeId, title) {
  if (!session.isLoggedIn) {
    toast('Log in to save favorites.', {
      type: 'info',
      action: { href: `/login?next=${encodeURIComponent(location.pathname + location.search)}`, label: 'Log in' },
    });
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
    button.dataset.cursor = l.cursor;
    refreshTooltip(button);
    document.dispatchEvent(new CustomEvent('dm:cursor-refresh'));
    if (on) {
      button.classList.remove('is-dropping');
      void button.offsetWidth; // restart the animation
      button.classList.add('is-dropping');
    }
  } else {
    const text = button.querySelector('[data-label]');
    if (text) text.textContent = on ? 'Saved' : 'Save';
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
