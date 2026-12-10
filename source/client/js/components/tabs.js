// Accessible tabs (WAI-ARIA tabs pattern) with a sliding indicator.
//   tabsMarkup('account', [{ id: 'profile', label: 'Profile' }, ...], 'Account sections')
//   initTabs(rootElement)
// Arrow keys / Home / End move between tabs; the panel slides in from the side
// you moved toward.
import { html } from '../dom.js';
import { reduceMotion, EASE } from '../motion.js';

export function tabsMarkup(prefix, tabs, label, selected = tabs[0].id) {
  return html`<div class="tabs__list" role="tablist" aria-label="${label}">
    ${tabs.map((t) => html`<button type="button" class="tab" role="tab" id="${prefix}-tab-${t.id}"
        aria-controls="${prefix}-panel-${t.id}" aria-selected="${t.id === selected}" tabindex="${t.id === selected ? '0' : '-1'}"
        data-tab="${t.id}">${t.label}${t.count !== undefined ? html`<span class="tab__count">${t.count}</span>` : ''}</button>`)}
    <span class="tabs__indicator" aria-hidden="true"></span>
  </div>`;
}

export function initTabs(root, { onChange } = {}) {
  const list = root.querySelector('[role="tablist"]');
  const tabs = [...list.querySelectorAll('[role="tab"]')];
  const indicator = list.querySelector('.tabs__indicator');
  const panelOf = (tab) => document.getElementById(tab.getAttribute('aria-controls'));
  let selected = tabs.find((t) => t.getAttribute('aria-selected') === 'true') || tabs[0];

  function moveIndicator(instant = false) {
    if (!indicator || !selected) return;
    if (instant) indicator.style.transition = 'none';
    indicator.style.width = `${selected.offsetWidth}px`;
    indicator.style.transform = `translateX(${selected.offsetLeft}px)`;
    if (instant) { void indicator.offsetWidth; indicator.style.transition = ''; }
  }

  function select(tab, { focus = false, instant = false } = {}) {
    const prev = selected;
    selected = tab;
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      const panel = panelOf(t);
      if (panel) panel.hidden = !on;
    }
    moveIndicator(instant);
    if (focus) tab.focus();
    const panel = panelOf(tab);
    if (panel && prev && prev !== tab && !reduceMotion()) {
      const dir = tabs.indexOf(tab) > tabs.indexOf(prev) ? 1 : -1;
      panel.animate([{ opacity: 0, transform: `translateX(${dir * 28}px)` }, { opacity: 1, transform: 'none' }],
        { duration: 420, easing: EASE });
    }
    if (prev !== tab) onChange?.(tab.dataset.tab);
  }

  list.addEventListener('click', (e) => {
    const t = e.target.closest('[role="tab"]');
    if (t) select(t);
  });
  list.addEventListener('keydown', (e) => {
    const i = tabs.indexOf(document.activeElement);
    if (i < 0) return;
    let next = null;
    if (e.key === 'ArrowRight') next = tabs[(i + 1) % tabs.length];
    else if (e.key === 'ArrowLeft') next = tabs[(i - 1 + tabs.length) % tabs.length];
    else if (e.key === 'Home') next = tabs[0];
    else if (e.key === 'End') next = tabs[tabs.length - 1];
    if (next) { e.preventDefault(); select(next, { focus: true }); }
  });

  const ro = new ResizeObserver(() => moveIndicator(true));
  ro.observe(list);
  document.fonts?.ready.then(() => moveIndicator(true));
  select(selected, { instant: true });

  return {
    select: (id) => { const t = tabs.find((x) => x.dataset.tab === id); if (t) select(t); },
    destroy: () => ro.disconnect(),
  };
}
