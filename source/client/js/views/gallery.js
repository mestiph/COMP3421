// Home opens with the showcase for guests and the recipe browser for members.
import { $, $$, html, render as paint, icons, btnIcon, plural, pad2, debounce, formatMinutes } from '../dom.js';
import { api } from '../api.js';
import { session, tagStore } from '../state.js';
import { latestProgress } from '../journey.mjs';
import { setQuery } from '../router.js';
import { recipeCard, indexRow, previewMedia, loadingCards, bindFavoriteToggles } from '../components/card.js';
import { segmented, initSegmented } from '../components/segmented.js';
import { initCarousel } from '../components/carousel.js';
import { attachTrail } from '../effects/trail.js';
import { flip, removeWithFlip, splitWords, observeReveals, finePointer, reduceMotion, lerp, clamp } from '../motion.js';

const SORTS = [
  { value: 'featured', label: 'Featured' }, { value: 'quickest', label: 'Quickest' },
  { value: 'az', label: 'A–Z' }, { value: 'newest', label: 'Newest' },
];
const VIEWS = [{ value: 'all', label: 'All' }, { value: 'favorites', label: 'Favorites' }, { value: 'mine', label: 'Mine' }];
const LAYOUTS = [{ value: 'grid', label: 'Grid view', icon: icons.grid }, { value: 'index', label: 'List view', icon: icons.list }];
const PAGE_SIZE = 12;
const TONES = ['red', 'navy', 'cream'];
const SURFACE = { red: 'red', navy: 'dark', cream: 'light' };

// ---------------------------------------------------------------- sections
function hero(deep) {
  return html`<section class="hero" data-surface="red">
    <div class="wrap hero__inner">
      <div class="hero__giant" aria-hidden="true" data-giant data-spot>
        <span class="giant">DishMark</span>
        <span class="giant giant--checker">DishMark</span>
      </div>
      <div class="hero__bottom">
        <h1 class="${deep ? '' : 'page-title '}hero__title" tabindex="-1" data-hero-title>Find recipes, save your favorites, and <em>pick up where you left off while cooking.</em></h1>
        <div class="hero__aside">
          <p>Search by dish or ingredient. Keep recipes you love in a collection of your own.</p>
          <div class="hero__ctas">
            <a class="btn btn--cream" href="#recipes" data-scroll-to data-magnetic>Browse recipes${btnIcon('arrowDown')}</a>
            <a class="btn btn--ghost-cream" href="/register">Create account</a>
          </div>
        </div>
      </div>
    </div>
  </section>`;
}

function statement() {
  return html`<section class="statement" aria-labelledby="statement-title" data-trail>
    <div class="wrap">
      <p class="label">Why DishMark</p>
      <div class="statement__grid">
        <h2 id="statement-title" class="statement__text" data-reveal data-split>Start with what’s <em>in the fridge.</em></h2>
        <p class="statement__aside" data-reveal>Search for an ingredient you have or filter by tags like Quick Meal and Vegetarian. As you cook, check off ingredients and steps, and use Keep screen on if your browser supports it.</p>
      </div>
    </div>
  </section>`;
}

function slide(r, i, n) {
  const tone = TONES[i % TONES.length];
  const btnTone = { red: 'btn--cream', navy: 'btn--red', cream: 'btn--primary' }[tone];
  return html`<article class="slide slide--${tone}" role="group" aria-roledescription="slide" aria-label="${i + 1} of ${n}"
      data-surface="${SURFACE[tone]}" data-vt-scope data-anchor="f${r.id}">
    <div class="slide__text">
      <h3 class="slide__title">${r.title}</h3>
      ${r.ingredientsPreview?.length ? html`<p class="slide__desc">Made with ${r.ingredientsPreview.join(', ')}.</p>` : ''}
      <p class="slide__meta">${formatMinutes(r.cookTimeMins).toUpperCase()} / SERVES ${r.servings} / BY ${r.author.displayName.toUpperCase()}</p>
      <a class="btn ${btnTone}" href="/recipes/${r.id}" draggable="false" aria-label="Open recipe: ${r.title}">Open recipe${btnIcon('arrowUpRight')}</a>
    </div>
    <div class="slide__art">
      <div class="slide__frame"><div class="slide__media" data-follow-tilt="10" data-vt-media="${r.id}">${previewMedia(r)}</div></div>
    </div>
  </article>`;
}

function featured(list) {
  return html`<section class="featured" aria-labelledby="featured-title">
    <div class="wrap section-head">
      <h2 id="featured-title" class="section-title">Featured <em>recipes</em></h2>
      <div class="carousel__controls">
        <button type="button" class="icon-btn icon-btn--lg" data-prev aria-label="Previous featured recipe" data-tooltip="Previous">${icons.chevronLeft}</button>
        <p class="carousel__count" aria-hidden="true"><span data-current>01</span> / ${pad2(list.length)}</p>
        <button type="button" class="icon-btn icon-btn--lg" data-next aria-label="Next featured recipe" data-tooltip="Next">${icons.chevronRight}</button>
      </div>
    </div>
    <div class="carousel" aria-roledescription="carousel" aria-label="Featured recipes">
      <div class="carousel__track" tabindex="0" aria-label="Featured recipes. Use the arrow keys to move between them." data-cursor="Drag">
        ${list.map((r, i) => slide(r, i, list.length))}
      </div>
      <div class="wrap carousel__dots">
        ${list.map((r, i) => html`<button type="button" class="carousel__dot" data-dot aria-label="Show featured recipe ${i + 1}: ${r.title}" aria-current="${i === 0}"><span></span></button>`)}
      </div>
    </div>
  </section>`;
}

const featuredSkeleton = () => html`<div class="wrap"><div class="skeleton skeleton--slide"><span></span><span></span><span></span></div></div>`;

// Fits the giant wordmark to the hero's width.
function fitGiant(box) {
  const words = $$('.giant', box);
  const fit = () => {
    words.forEach((w) => { w.style.fontSize = '100px'; });
    const natural = words[0].offsetWidth || 1;
    const size = Math.max(48, (100 * box.clientWidth) / natural);
    words.forEach((w) => { w.style.fontSize = `${size.toFixed(1)}px`; });
  };
  fit();
  const ro = new ResizeObserver(fit);
  ro.observe(box);
  document.fonts?.ready.then(fit);
  return () => ro.disconnect();
}

// Floating photo that follows the pointer over the List layout, leaning with
// horizontal speed (mouse-follow rotation).
function initIndexPreview(view, grid, recipeOf) {
  if (!finePointer()) return () => {};
  const el = document.createElement('div');
  el.className = 'index-preview';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<div class="index-preview__inner"></div>';
  view.append(el);
  const inner = el.firstElementChild;
  let x = 0; let y = 0; let px = 0; let py = 0; let rot = 0; let raf = 0; let active = null;

  const tick = () => {
    raf = 0;
    const nx = lerp(px, x, reduceMotion() ? 1 : 0.16);
    const ny = lerp(py, y, reduceMotion() ? 1 : 0.16);
    const vx = nx - px;
    px = nx; py = ny;
    rot = reduceMotion() ? 0 : lerp(rot, clamp(vx * 0.9, -12, 12), 0.2);
    el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) rotate(${rot.toFixed(2)}deg)`;
    if (active && (Math.abs(x - px) > 0.3 || Math.abs(y - py) > 0.3 || Math.abs(rot) > 0.1)) raf = requestAnimationFrame(tick);
  };
  const hide = () => {
    active = null;
    el.classList.remove('is-visible');
    delete inner.dataset.vtMedia;
  };
  grid.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const row = e.target.closest('.index-row');
    if (!row || row === active) return;
    const r = recipeOf(Number(row.dataset.recipeId));
    if (!r) return;
    if (!active) { px = x = e.clientX; py = y = e.clientY; }
    active = row;
    paint(inner, previewMedia(r));
    inner.dataset.vtMedia = r.id;
    el.classList.add('is-visible');
    if (!raf) raf = requestAnimationFrame(tick);
  });
  grid.addEventListener('pointermove', (e) => {
    x = e.clientX; y = e.clientY;
    if (active && !raf) raf = requestAnimationFrame(tick);
  });
  grid.addEventListener('pointerout', (e) => {
    if (!e.relatedTarget || !e.relatedTarget.closest?.('.index-row')) hide();
  });
  return hide;
}

// ---------------------------------------------------------------- view
export async function render({ main, query }) {
  const resume = latestProgress(session.user);
  const loggedIn = session.isLoggedIn;
  const state = {
    q: (query.q || '').slice(0, 100),
    sort: SORTS.some((s) => s.value === query.sort) ? query.sort : 'featured',
    tag: Number(query.tag) || null,
    view: loggedIn && ['favorites', 'mine'].includes(query.view) ? query.view : 'all',
    layout: query.layout === 'index' ? 'index' : 'grid',
    page: 1, total: 0, pages: 1,
  };
  const deep = !loggedIn && !!(query.q || query.tag || query.view || query.sort || query.layout);
  const loaded = new Map(); // id -> recipe, for the List preview and layout switches
  let order = [];
  let requestId = 0;
  const cleanups = [];
  const titleFor = () => ({ all: 'All recipes', favorites: 'Your favorites', mine: 'Your recipes' }[state.view]);
  // Coming back to this page (Back button): reload as many "Show more" pages as
  // were open, so the recipe you opened is still on the page.
  const restoredPages = clamp(Math.floor(Number(history.state?.pages)) || 1, 1, 4);
  const savePages = (n) => { try { history.replaceState({ ...(history.state || {}), pages: n }, ''); } catch { /* ignore */ } };

  paint(main, html`
    ${loggedIn ? '' : html`
      ${hero(deep)}
      ${statement()}
      <div data-featured>${featuredSkeleton()}</div>`}
    <section class="results${loggedIn ? ' results--home' : ''}" id="recipes" aria-labelledby="results-title">
      <div class="wrap">
        <div class="section-head">
          ${loggedIn
            ? html`<h1 id="results-title" class="section-title page-title" tabindex="-1" data-results-title>${titleFor()}</h1>`
            : html`<h2 id="results-title" class="section-title${deep ? ' page-title' : ''}" tabindex="-1" data-results-title>${titleFor()}</h2>`}
          ${loggedIn ? html`<a class="btn btn--primary" href="/recipes/new">New recipe${btnIcon('plus')}</a>` : ''}
        </div>
        ${resume ? html`<p class="resume-cooking"><a class="btn btn--secondary" href="/recipes/${resume.id}">Continue cooking · ${resume.title}</a></p>` : ''}
        <div class="toolbar">
          <form class="search${state.q ? ' has-value' : ''}" role="search" data-search>
            <label for="search-input" class="visually-hidden">Search recipes by name or ingredient</label>
            <input id="search-input" type="search" name="q" value="${state.q}" maxlength="100"
                   placeholder="Search by dish or ingredient" autocomplete="off" enterkeyhint="search">
            <button type="button" class="search__icon" data-clear-search aria-label="Clear search" data-tooltip="Clear search"
              ${state.q ? '' : html`disabled aria-hidden="true"`}>${icons.searchMorph}</button>
            <kbd class="search__kbd" aria-hidden="true">/</kbd>
          </form>
          ${segmented('sort', 'Sort recipes by', SORTS, state.sort)}
          <div class="toolbar__end">
            ${loggedIn ? segmented('view', 'Show', VIEWS, state.view) : ''}
            ${segmented('layout', 'Layout', LAYOUTS, state.layout, { iconOnly: true })}
          </div>
        </div>
        <div class="tag-filters" data-tag-filters hidden>
          <div class="tag-filter" id="recipe-tags" role="group" aria-label="Filter by tag" data-tags></div>
          <input class="tag-filter__scrollbar" type="range" min="0" step="any" value="0"
            aria-label="Scroll recipe tags" aria-controls="recipe-tags" data-tag-scrollbar data-hide-cursor-on-hold hidden>
          <details class="tag-filter__mobile">
            <summary class="btn tag-filter__trigger">
              <span class="visually-hidden">Filter by tag. </span><span data-tag-label>All tags</span>
              ${btnIcon('chevronDown')}
            </summary>
            <div class="dropdown__menu tag-filter__menu" role="group" aria-label="Recipe tags" data-mobile-tags></div>
          </details>
        </div>
        <p class="result-line" aria-live="polite" data-result-line></p>
        <ul class="${state.layout === 'index' ? 'index-list' : 'card-grid'}" data-grid aria-busy="true">${loadingCards(6)}</ul>
        <div class="load-more" data-more></div>
      </div>
    </section>`);

  const grid = $('[data-grid]', main);
  const tagFilters = $('[data-tag-filters]', main);
  const tagsEl = $('[data-tags]', main);
  const tagScrollbar = $('[data-tag-scrollbar]', main);
  const tagMenu = $('.tag-filter__mobile', main);
  const tagTrigger = $('summary', tagMenu);
  const tagLabel = $('[data-tag-label]', tagMenu);
  const mobileTags = $('[data-mobile-tags]', tagMenu);
  const resultLine = $('[data-result-line]', main);
  const moreEl = $('[data-more]', main);
  const searchForm = $('[data-search]', main);
  const searchInput = $('#search-input', main);
  const clearBtn = $('[data-clear-search]', main);
  const titleEl = $('[data-results-title]', main);

  cleanups.push(initSegmented(main));
  const showcaseReady = loggedIn ? null : initShowcase(main, cleanups);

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

  const syncTagControls = () => {
    const value = state.tag ? String(state.tag) : '';
    tagLabel.textContent = tags.find((tag) => tag.id === state.tag)?.name ?? 'All tags';
    $$('[data-tag]', tagFilters).forEach((chip) => {
      chip.setAttribute('aria-pressed', String(chip.dataset.tag === value));
    });
  };
  const setTag = (value) => {
    state.tag = Number(value) || null;
    syncTagControls();
    load();
  };
  const tagsReady = tagStore.load().then((t) => {
    tags = t;
    if (state.tag && !tags.some((x) => x.id === state.tag)) state.tag = null;
    const options = [{ id: '', name: 'All tags' }, ...tags];
    const tagButtons = (className) => options.map(({ id, name, recipeCount }) => html`
      <button type="button" class="${className}" data-tag="${id}">
        <span>${name}</span>
        ${id === '' ? '' : html`<span class="chip__count">${recipeCount}</span>`}
      </button>`);
    paint(tagsEl, tagButtons('chip'));
    paint(mobileTags, tagButtons('dropdown__item'));
    syncTagControls();
    tagFilters.hidden = false;
    syncTagScrollbar();
    if (state.tag && state.total) resultLine.textContent = describe();
  }).catch(() => { tagFilters.hidden = true; });
  const closeTagMenu = (e) => {
    if (tagMenu.open && !tagMenu.contains(e.target)) tagMenu.open = false;
  };
  document.addEventListener('pointerdown', closeTagMenu);
  cleanups.push(() => document.removeEventListener('pointerdown', closeTagMenu));
  tagMenu.addEventListener('toggle', () => {
    if (!tagMenu.open) return;
    const selected = $('[aria-pressed="true"]', mobileTags);
    if (selected) mobileTags.scrollTop = Math.max(0, selected.offsetTop + selected.offsetHeight - mobileTags.clientHeight);
  });
  tagMenu.addEventListener('focusout', (e) => {
    if (e.relatedTarget && !tagMenu.contains(e.relatedTarget)) tagMenu.open = false;
  });
  tagMenu.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && tagMenu.open) {
      e.preventDefault();
      tagMenu.open = false;
      tagTrigger.focus({ preventScroll: true });
    }
  });

  // ---- Results ----
  const hasFilters = () => !!(state.q || state.tag);
  const itemMarkup = (r, i) => (state.layout === 'index' ? indexRow(r, i) : recipeCard(r));

  function emptyState() {
    const box = (title, text, action) => html`<li class="empty"><h2>${title}</h2><p>${text}</p>${action}</li>`;
    if (state.view === 'favorites' && !hasFilters()) {
      return box('No favorites yet', 'Tap the ribbon on any recipe card to keep it here for later.',
        html`<button type="button" class="btn btn--primary" data-set-view="all">Browse all recipes${btnIcon('arrow')}</button>`);
    }
    if (state.view === 'mine' && !hasFilters()) {
      return box("You haven't added a recipe yet", 'Write down a dish you cook often. A phone photo is fine; DishMark resizes it for you.',
        html`<a class="btn btn--primary" href="/recipes/new">Add your first recipe${btnIcon('plus')}</a>`);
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

  function drawAll() {
    grid.className = state.layout === 'index' ? 'index-list' : 'card-grid';
    paint(grid, order.length ? html`${order.map((id, i) => itemMarkup(loaded.get(id), i))}` : emptyState());
  }

  async function load({ append = false, pages = 1 } = {}) {
    const id = ++requestId;
    if (!append) { state.page = pages; grid.setAttribute('aria-busy', 'true'); }
    setQuery({
      q: state.q, sort: state.sort === 'featured' ? '' : state.sort, tag: state.tag || '',
      view: state.view === 'all' ? '' : state.view, layout: state.layout === 'grid' ? '' : state.layout,
    });
    try {
      const data = await api.recipes({
        q: state.q, sort: state.sort, tag: state.tag || '',
        // A fresh load may fetch several pages at once (see restoredPages).
        page: append ? state.page : 1, limit: append ? PAGE_SIZE : PAGE_SIZE * state.page,
        favorites: state.view === 'favorites', mine: state.view === 'mine',
      });
      if (id !== requestId) return; // a newer request superseded this one
      state.total = data.total;
      state.pages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
      state.page = Math.min(state.page, state.pages);
      savePages(state.page);
      data.recipes.forEach((r) => loaded.set(r.id, r));
      if (append) {
        const start = order.length;
        order = order.concat(data.recipes.map((r) => r.id));
        flip(grid, () => grid.insertAdjacentHTML('beforeend', html`${data.recipes.map((r, i) => itemMarkup(r, start + i))}`.toString()));
      } else {
        order = data.recipes.map((r) => r.id);
        // Show the first set immediately so cards are ready when the page arrives.
        if (id === 1) drawAll();
        else flip(grid, drawAll);
      }
      resultLine.textContent = data.total ? describe() : '';
      paint(moreEl, state.page < state.pages
        ? html`<button type="button" class="btn btn--secondary" data-load-more>Show more recipes${btnIcon('arrowDown')}</button>` : '');
    } catch (err) {
      if (id !== requestId) return;
      paint(grid, html`<li class="empty"><h2>Recipes didn't load</h2><p>${err.message}</p>
        <button type="button" class="btn btn--secondary" data-retry>Try again</button></li>`);
      resultLine.textContent = '';
    } finally {
      if (id === requestId) grid.setAttribute('aria-busy', 'false');
    }
  }

  // ---- Search with the magnifier that morphs into a clear button ----
  const syncSearchIcon = () => {
    const has = !!searchInput.value;
    searchForm.classList.toggle('has-value', has);
    clearBtn.disabled = !has;
    if (has) clearBtn.removeAttribute('aria-hidden'); else clearBtn.setAttribute('aria-hidden', 'true');
  };
  const onSearch = debounce(() => { state.q = searchInput.value.trim(); load(); }, 260);
  searchInput.addEventListener('input', () => { syncSearchIcon(); onSearch(); });
  searchForm.addEventListener('submit', (e) => { e.preventDefault(); state.q = searchInput.value.trim(); load(); });
  clearBtn.addEventListener('click', () => {
    searchInput.value = '';
    syncSearchIcon();
    state.q = '';
    load();
    searchInput.focus();
  });

  main.addEventListener('change', (e) => {
    const { name, value } = e.target;
    if (name === 'sort') { state.sort = value; load(); }
    if (name === 'view') { state.view = value; titleEl.textContent = titleFor(); load(); }
    if (name === 'layout') {
      state.layout = value;
      setQuery({
        q: state.q, sort: state.sort === 'featured' ? '' : state.sort, tag: state.tag || '',
        view: state.view === 'all' ? '' : state.view, layout: value === 'grid' ? '' : value,
      });
      hidePreview();
      flip(grid, drawAll, { duration: 620 });
    }
  });

  main.addEventListener('click', async (e) => {
    const scrollLink = e.target.closest('[data-scroll-to]');
    if (scrollLink) {
      e.preventDefault();
      $('#recipes', main).scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' });
      titleEl.focus({ preventScroll: true });
      return;
    }
    const chip = e.target.closest('[data-tag]');
    if (chip) {
      setTag(chip.dataset.tag);
      if (mobileTags.contains(chip)) {
        tagMenu.open = false;
        tagTrigger.focus({ preventScroll: true });
      }
      return;
    }
    const more = e.target.closest('[data-load-more]');
    if (more) {
      more.disabled = true;
      state.page += 1;
      await load({ append: true });
      return;
    }
    if (e.target.closest('[data-clear]')) {
      state.q = ''; state.tag = null; searchInput.value = '';
      syncSearchIcon(); syncTagControls(); load(); searchInput.focus();
      return;
    }
    if (e.target.closest('[data-retry]')) { load(); return; }
    const setView = e.target.closest('[data-set-view]');
    if (setView) {
      const radio = $(`input[name="view"][value="${setView.dataset.setView}"]`, main);
      if (radio) { radio.checked = true; radio.dispatchEvent(new Event('change', { bubbles: true })); }
    }
  });

  // In the Favorites view, un-saving a recipe removes its card (and the rest reflow).
  cleanups.push(bindFavoriteToggles(main, (id, isFav, card) => {
    const rec = loaded.get(id);
    if (rec) rec.isFavorite = isFav; // keeps the right state when the layout is switched
    if (state.view === 'favorites' && !isFav && card && grid.contains(card)) {
      order = order.filter((x) => x !== id);
      state.total -= 1;
      removeWithFlip(grid, card.closest('li')).then(() => {
        if (!order.length) paint(grid, emptyState());
      });
      resultLine.textContent = state.total ? describe() : '';
    }
  }));

  const hidePreview = initIndexPreview(main, grid, (id) => loaded.get(id));
  cleanups.push(hidePreview);

  // Press "/" to jump to search
  const onKey = (e) => {
    if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
      e.preventDefault();
      searchInput.focus();
    }
  };
  document.addEventListener('keydown', onKey);

  // Wait for every section that changes the page's height, so the router can
  // restore the scroll position exactly (Back lands on the recipe you opened).
  await Promise.all([load({ pages: restoredPages }), tagsReady, showcaseReady]);
  if (deep) $('#recipes', main).scrollIntoView({ block: 'start' });

  return () => {
    cleanups.forEach((fn) => { try { fn(); } catch { /* ignore */ } });
    document.removeEventListener('keydown', onKey);
    requestId++;
  };
}

function initShowcase(main, cleanups) {
  cleanups.push(fitGiant($('[data-giant]', main)));
  splitWords($('[data-hero-title]', main), { delay: 150 }).classList.add('is-in');
  $$('[data-split]', main).forEach((el) => splitWords(el));
  cleanups.push(observeReveals(main), attachTrail($('[data-trail]', main)));

  const box = $('[data-featured]', main);
  return api.recipes({ featured: true, limit: 8 }).then((feat) => {
    if (feat.recipes.length) {
      paint(box, featured(feat.recipes));
      cleanups.push(initCarousel(box));
    } else {
      box.replaceChildren();
    }
  }).catch(() => { box.replaceChildren(); });
}
