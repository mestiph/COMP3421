// Shared recipe gallery for guests and members.
import { $, $$, html, render as paint, icons, btnIcon, plural } from '../dom.js';
import { api } from '../api.js';
import { session, tagStore } from '../state.js';
import { latestProgress } from '../journey.mjs';
import { setQuery } from '../router.js';
import { recipeCard, loadingCards, bindCardMotion, bindFavoriteToggles } from '../components/card.js';
import { segmented, initSegmented } from '../components/segmented.js';
import { clamp, flip, removeWithFlip } from '../motion.js';

const SORTS = [
  { value: 'featured', label: 'Featured' }, { value: 'quickest', label: 'Quickest' },
  { value: 'az', label: 'A–Z' }, { value: 'newest', label: 'Newest' },
];
const VIEWS = [{ value: 'all', label: 'All' }, { value: 'favorites', label: 'Favorites' }, { value: 'mine', label: 'Mine' }];
const PAGE_SIZE = 12;

export async function render({ main, query, signal }) {
  const resume = latestProgress(session.user);
  const loggedIn = session.isLoggedIn;
  const state = {
    q: (query.q || '').slice(0, 100),
    sort: SORTS.some((s) => s.value === query.sort) ? query.sort : 'featured',
    tag: Number(query.tag) || null,
    view: loggedIn && ['favorites', 'mine'].includes(query.view) ? query.view : 'all',
    page: 1, total: 0, pages: 1,
  };
  let activeRequest;
  let searchTimer;
  const cleanups = [];
  const titleFor = () => ({ all: 'All recipes', favorites: 'Your favorites', mine: 'Your recipes' }[state.view]);
  // Coming back to this page (Back button): reload as many "Show more" pages as
  // were open, so the recipe you opened is still on the page.
  const restoredPages = clamp(Math.floor(Number(history.state?.pages)) || 1, 1, 4);
  const savePages = (n) => { try { history.replaceState({ ...(history.state || {}), pages: n }, ''); } catch { /* ignore */ } };

  paint(main, html`
    <section class="results" id="recipes" aria-labelledby="results-title">
      <div class="wrap">
        <div class="section-head">
          <h1 id="results-title" class="section-title page-title" tabindex="-1" data-results-title>${titleFor()}</h1>
          ${loggedIn ? html`<a class="btn btn--primary" href="/recipes/new">New recipe${btnIcon('plus', 'grow')}</a>` : ''}
        </div>
        ${resume ? html`<p class="resume-cooking"><a class="btn btn--secondary" href="/recipes/${resume.id}">Continue cooking · ${resume.title}</a></p>` : ''}
        <div class="toolbar">
          <form class="search${state.q ? ' has-value' : ''}" role="search" data-search>
            <label for="search-input" class="visually-hidden">Search recipes by name or ingredient</label>
            <input id="search-input" type="search" name="q" value="${state.q}" maxlength="100"
                   placeholder="Dish or ingredient" autocomplete="off" enterkeyhint="search">
            <button type="button" class="search__icon" data-clear-search aria-label="Clear search" data-tooltip="Clear search"
              ${state.q ? '' : html`disabled aria-hidden="true"`}>${icons.searchMorph}</button>
            <kbd class="search__kbd" aria-hidden="true">/</kbd>
          </form>
          <div class="toolbar__sort">${segmented('sort', 'Sort recipes by', SORTS, state.sort)}</div>
          ${loggedIn ? segmented('view', 'Show', VIEWS, state.view) : ''}
        </div>
        <div class="tag-filters" data-tag-filters>
          <div class="tag-filter" id="recipe-tags" role="group" aria-label="Filter by tag" data-tags></div>
          <input class="tag-filter__scrollbar" type="range" min="0" step="any" value="0"
            aria-label="Scroll recipe tags" aria-controls="recipe-tags" data-tag-scrollbar hidden>
          <div class="tag-filter__mobile">
            <details name="gallery-options">
              <summary class="btn tag-filter__trigger"><span>All tags</span>${icons.chevronDown}</summary>
              <div class="dropdown__menu tag-filter__menu" role="group" aria-label="Recipe tags" data-mobile-tags></div>
            </details>
            <details name="gallery-options">
              <summary class="btn sort-trigger"><span></span>${icons.chevronDown}</summary>
              <div class="dropdown__menu tag-filter__menu" role="group" aria-label="Sort recipes by">
                ${SORTS.map(({ value, label }) => html`<button type="button" class="chip" data-mobile-sort="${value}">${label}</button>`)}
              </div>
            </details>
          </div>
        </div>
        <p class="result-line" aria-live="polite" data-result-line></p>
        <ul class="card-grid" data-grid aria-busy="true">${loadingCards(6)}</ul>
        <div class="load-more" data-more></div>
      </div>
    </section>`);

  const grid = $('[data-grid]', main);
  const resetMotion = bindCardMotion(main, signal);
  const tagFilters = $('[data-tag-filters]', main);
  const tagsEl = $('[data-tags]', main);
  const tagScrollbar = $('[data-tag-scrollbar]', main);
  const mobileFilters = $('.tag-filter__mobile', main);
  const tagTrigger = $('.tag-filter__trigger', mobileFilters);
  const sortTrigger = $('.sort-trigger', mobileFilters);
  const mobileTags = $('[data-mobile-tags]', mobileFilters);
  const resultLine = $('[data-result-line]', main);
  const moreEl = $('[data-more]', main);
  const searchForm = $('[data-search]', main);
  const searchInput = $('#search-input', main);
  const clearBtn = $('[data-clear-search]', main);
  const titleEl = $('[data-results-title]', main);

  cleanups.push(initSegmented(main));

  // ---- Tags ----
  let tags = [];
  let tagThumbWidth = 0;
  let tagDrag = null;
  const syncTagScrollbar = () => {
    const width = tagsEl.clientWidth;
    const max = tagsEl.scrollWidth - width;
    tagScrollbar.hidden = max <= 0;
    if (max <= 0) return;
    tagScrollbar.max = max;
    tagScrollbar.value = tagsEl.scrollLeft;
    tagThumbWidth = Math.max(28, width * width / tagsEl.scrollWidth);
    tagScrollbar.style.setProperty('--tag-scroll-thumb', `${tagThumbWidth}px`);
  };
  const tagResize = new ResizeObserver(syncTagScrollbar);
  tagResize.observe(tagsEl);
  cleanups.push(() => tagResize.disconnect());
  tagScrollbar.addEventListener('input', () => { tagsEl.scrollLeft = tagScrollbar.valueAsNumber; });
  tagsEl.addEventListener('scroll', () => { tagScrollbar.value = tagsEl.scrollLeft; }, { passive: true });
  const moveTagThumb = (e) => {
    if (e.pointerId !== tagDrag?.id) return;
    tagsEl.scrollLeft = (e.clientX - tagDrag.left - tagDrag.grabOffset) * tagDrag.scrollPerPixel;
  };
  tagScrollbar.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    const { left, width } = tagScrollbar.getBoundingClientRect();
    const travel = width - tagThumbWidth;
    if (travel <= 0) return;
    const scrollPerPixel = Number(tagScrollbar.max) / travel;
    const offset = e.clientX - left - tagsEl.scrollLeft / scrollPerPixel;
    const grabOffset = offset >= 0 && offset <= tagThumbWidth ? offset : tagThumbWidth / 2;
    e.preventDefault();
    tagScrollbar.focus({ preventScroll: true });
    tagScrollbar.setPointerCapture(e.pointerId);
    tagDrag = { id: e.pointerId, left, grabOffset, scrollPerPixel };
    tagScrollbar.classList.add('is-dragging');
    moveTagThumb(e);
  });
  tagScrollbar.addEventListener('pointermove', moveTagThumb);
  const finishTagDrag = (e) => {
    if (e.pointerId !== tagDrag?.id) return;
    tagDrag = null;
    tagScrollbar.classList.remove('is-dragging');
  };
  window.addEventListener('pointerup', finishTagDrag, true);
  window.addEventListener('pointercancel', finishTagDrag, true);
  tagScrollbar.addEventListener('lostpointercapture', finishTagDrag);
  cleanups.push(() => {
    window.removeEventListener('pointerup', finishTagDrag, true);
    window.removeEventListener('pointercancel', finishTagDrag, true);
  });

  const syncFilterControls = () => {
    const value = state.tag ? String(state.tag) : '';
    const tagName = tags.find(tag => tag.id === state.tag)?.name || 'All tags';
    const sortName = SORTS.find(sort => sort.value === state.sort).label;
    $('span', tagTrigger).textContent = tagName;
    $('span', sortTrigger).textContent = sortName;
    tagTrigger.setAttribute('aria-label', 'Filter by tag, ' + tagName);
    sortTrigger.setAttribute('aria-label', 'Sort by ' + sortName);
    $$('[data-mobile-sort]', mobileFilters).forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.mobileSort === state.sort));
    });
    $$('[data-tag]', tagFilters).forEach((chip) => {
      chip.setAttribute('aria-pressed', String(chip.dataset.tag === value));
    });
  };
  syncFilterControls();
  const tagsReady = tagStore.load().then((t) => {
    if (signal.aborted) return;
    tags = t;
    const options = [{ id: '', name: 'All tags' }, ...tags];
    const tagButtons = options.map(({ id, name, recipeCount }) => html`
      <button type="button" class="chip" data-tag="${id}">
        <span>${name}</span>
        ${id === '' ? '' : html`<span class="chip__count">${recipeCount}</span>`}
      </button>`);
    paint(tagsEl, tagButtons);
    paint(mobileTags, tagButtons);
    syncFilterControls();
    syncTagScrollbar();
    if (state.tag && !tags.some((tag) => tag.id === state.tag)) return applyFilters({ tag: null });
    if (state.tag && !activeRequest && resultLine.textContent) resultLine.textContent = describe();
  }).catch(() => { if (!signal.aborted) tagsEl.hidden = true; });
  function closeMobileMenu(menu) {
    menu.open = false;
    $('summary', menu).focus({ preventScroll: true });
  }
  document.addEventListener('pointerdown', (e) => {
    const menu = $('details[open]', mobileFilters);
    if (menu && !menu.contains(e.target)) menu.open = false;
  }, { signal });
  mobileFilters.addEventListener('focusout', (e) => {
    const menu = e.target.closest('details');
    if (menu && e.relatedTarget && !menu.contains(e.relatedTarget)) menu.open = false;
  });
  mobileFilters.addEventListener('keydown', (e) => {
    const menu = e.target.closest('details[open]');
    if (menu && e.key === 'Escape') {
      e.preventDefault();
      closeMobileMenu(menu);
    }
  });

  // ---- Results ----
  const hasFilters = () => !!(state.q || state.tag);

  function emptyState() {
    const box = (title, text, action) => html`<li class="empty"><h2>${title}</h2><p>${text}</p>${action}</li>`;
    if (state.view === 'favorites' && !hasFilters()) {
      return box('No favorites yet', 'Tap the ribbon on any recipe card to keep it here for later.',
        html`<button type="button" class="btn btn--primary" data-set-view="all">Browse all recipes${btnIcon('arrow')}</button>`);
    }
    if (state.view === 'mine' && !hasFilters()) {
      return box("You haven't added a recipe yet", 'Use New recipe to add a dish to DishMark.', '');
    }
    return box(state.q ? html`No recipes match “${state.q}”` : 'No recipes with this tag',
      'Try a different word or tag, or clear the filters to see everything.',
      html`<button type="button" class="btn btn--secondary" data-clear>Clear search and filters</button>`);
  }

  function describe() {
    const tagName = state.tag ? tags.find((t) => t.id === state.tag)?.name : '';
    const parts = [plural(state.total, 'recipe')];
    if (state.q) parts.push(`matching “${state.q}”`);
    if (tagName) parts.push(`tagged ${tagName}`);
    return parts.join(' ');
  }

  function renderMore() {
    paint(moreEl, state.page < state.pages
      ? html`<button type="button" class="btn btn--secondary" data-load-more>Show more recipes${btnIcon('arrowDown')}</button>` : '');
  }

  async function load({ append = false, pages = 1 } = {}) {
    if (signal.aborted) return;
    activeRequest?.abort();
    const request = new AbortController();
    activeRequest = request;
    const isCurrent = () => activeRequest === request && !request.signal.aborted && !signal.aborted;
    const nextPage = append ? state.page + 1 : 1;
    grid.setAttribute('aria-busy', 'true');
    if (!append) {
      paint(moreEl, '');
      setQuery({
        q: state.q, sort: state.sort === 'featured' ? '' : state.sort, tag: state.tag || '',
        view: state.view === 'all' ? '' : state.view,
      });
    }

    try {
      const data = await api.recipes({
        q: state.q, sort: state.sort, tag: state.tag || '',
        page: nextPage, limit: append ? PAGE_SIZE : PAGE_SIZE * pages,
        favorites: state.view === 'favorites', mine: state.view === 'mine',
      }, { signal: request.signal });
      if (!isCurrent()) return;

      state.total = data.total;
      state.pages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
      state.page = Math.min(append ? nextPage : pages, state.pages);
      savePages(state.page);
      const cards = html`${data.recipes.map(recipe => recipeCard(recipe))}`;
      resetMotion();
      const draw = () => {
        if (append) grid.insertAdjacentHTML('beforeend', cards.toString());
        else paint(grid, data.recipes.length ? cards : emptyState());
      };
      // Keep first paint and Back immediate, including the shared photo landing.
      if (grid.querySelector('[data-flip]')) flip(grid, draw);
      else draw();
      resultLine.textContent = data.total ? describe() : '';
      renderMore();
    } catch (err) {
      if (!isCurrent()) return;
      if (append) {
        paint(moreEl, html`<p role="alert">More recipes didn't load. ${err.message}</p>
          <button type="button" class="btn btn--secondary" data-load-more>Retry</button>`);
      } else {
        resetMotion();
        paint(grid, html`<li class="empty"><h2>Recipes didn't load</h2><p>${err.message}</p>
          <button type="button" class="btn btn--secondary" data-retry="${pages}">Try again</button></li>`);
        resultLine.textContent = '';
      }
    } finally {
      if (isCurrent()) {
        activeRequest = undefined;
        grid.setAttribute('aria-busy', 'false');
      }
    }
  }

  // ---- Search and filters ----
  function applyFilters(changes = {}) {
    clearTimeout(searchTimer);
    const next = { q: searchInput.value.trim(), ...changes };
    if (signal.aborted || Object.entries(next).every(([key, value]) => state[key] === value)) return;
    Object.assign(state, next);
    titleEl.textContent = titleFor();
    syncFilterControls();
    savePages(1);
    return load();
  }

  function syncSearchIcon() {
    const hasSearch = Boolean(searchInput.value);
    searchForm.classList.toggle('has-value', hasSearch);
    clearBtn.disabled = !hasSearch;
    if (hasSearch) clearBtn.removeAttribute('aria-hidden');
    else clearBtn.setAttribute('aria-hidden', 'true');
  }

  function clearSearch(changes) {
    searchInput.value = '';
    syncSearchIcon();
    applyFilters(changes);
    searchInput.focus();
  }

  searchInput.addEventListener('input', () => {
    syncSearchIcon();
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => applyFilters(), 260);
  });
  searchForm.addEventListener('submit', (e) => { e.preventDefault(); applyFilters(); });
  clearBtn.addEventListener('click', () => clearSearch());

  main.addEventListener('change', (e) => {
    const { name, value } = e.target;
    if (name === 'sort') applyFilters({ sort: value });
    if (name === 'view') applyFilters({ view: value });
  });

  main.addEventListener('click', (e) => {
    const sort = e.target.closest('[data-mobile-sort]');
    if (sort) {
      // Use the same radio change handler and pill position at both widths.
      $(`input[name="sort"][value="${sort.dataset.mobileSort}"]`, main).click();
      closeMobileMenu(sort.closest('details'));
      return;
    }
    const chip = e.target.closest('[data-tag]');
    if (chip) {
      applyFilters({ tag: Number(chip.dataset.tag) || null });
      if (mobileTags.contains(chip)) closeMobileMenu(chip.closest('details'));
      return;
    }
    const more = e.target.closest('[data-load-more]');
    if (more) {
      if (searchInput.value.trim() !== state.q) { applyFilters(); return; }
      more.disabled = true;
      load({ append: true });
      return;
    }
    if (e.target.closest('[data-clear]')) {
      clearSearch({ tag: null });
      return;
    }
    const retry = e.target.closest('[data-retry]');
    if (retry) {
      if (searchInput.value.trim() !== state.q) applyFilters();
      else { clearTimeout(searchTimer); load({ pages: Number(retry.dataset.retry) }); }
      return;
    }
    const setView = e.target.closest('[data-set-view]');
    if (setView) {
      const radio = $(`input[name="view"][value="${setView.dataset.setView}"]`, main);
      if (radio) { radio.checked = true; radio.dispatchEvent(new Event('change', { bubbles: true })); }
    }
  });

  // In the Favorites view, un-saving a recipe removes its card (and the rest reflow).
  cleanups.push(bindFavoriteToggles(main, async (_id, isFav, card) => {
    if (state.view === 'favorites' && !isFav && card && grid.contains(card)) {
      const removed = await removeWithFlip(grid, card.closest('li'));
      if (!removed || signal.aborted || state.view !== 'favorites') return;
      state.total -= 1;
      if (!state.total) paint(grid, emptyState());
      resultLine.textContent = state.total ? describe() : '';
    }
  }));

  // Press "/" to jump to search
  const onKey = (e) => {
    if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
      e.preventDefault();
      searchInput.focus();
    }
  };
  document.addEventListener('keydown', onKey);

  signal.addEventListener('abort', () => {
    clearTimeout(searchTimer);
    activeRequest?.abort();
  }, { once: true });

  // Wait for every section that changes the page's height, so the router can
  // restore the scroll position exactly (Back lands on the recipe you opened).
  await Promise.all([load({ pages: restoredPages }), tagsReady]);

  return () => {
    cleanups.forEach((fn) => { try { fn(); } catch { /* ignore */ } });
    document.removeEventListener('keydown', onKey);
  };
}
