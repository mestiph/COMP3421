// Tooltips for any element with data-tooltip="…". One shared bubble:
//   - mouse: appears after a short pause; moving between tooltips is instant
//   - keyboard: appears immediately on focus
//   - Esc, scrolling, or pressing anything hides it
// Icon-only buttons already carry an aria-label, so the bubble is visual; other
// elements get aria-describedby while it is showing.
import { clamp } from '../motion.js';

let instance = null;

export function initTooltips() {
  const tip = document.createElement('div');
  tip.className = 'tooltip';
  tip.id = 'dm-tooltip';
  tip.setAttribute('role', 'tooltip');
  const canPopover = typeof tip.showPopover === 'function';
  if (canPopover) tip.setAttribute('popover', 'manual');
  tip.innerHTML = '<span class="tooltip__text"></span>';
  document.body.append(tip);
  const text = tip.firstElementChild;

  let current = null;
  let showTimer = 0;
  let warmUntil = 0;

  function position(el) {
    const r = el.getBoundingClientRect();
    const t = tip.getBoundingClientRect();
    let top = r.top - t.height - 10;
    let placement = 'top';
    if (top < 8) { top = r.bottom + 10; placement = 'bottom'; }
    const left = clamp(r.left + r.width / 2 - t.width / 2, 8, window.innerWidth - t.width - 8);
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
    tip.dataset.placement = placement;
    tip.style.setProperty('--arrow-x', `${r.left + r.width / 2 - left}px`);
  }

  function show(el) {
    if (!el.isConnected || !el.dataset.tooltip) return;
    current = el;
    text.textContent = el.dataset.tooltip;
    if (canPopover) { try { if (tip.matches(':popover-open')) tip.hidePopover(); tip.showPopover(); } catch { /* ignore */ } }
    position(el);
    tip.classList.add('is-visible');
    if (!el.hasAttribute('aria-label') && !el.hasAttribute('aria-describedby')) {
      el.setAttribute('aria-describedby', tip.id);
      el.dataset.tipDescribed = '1';
    }
  }

  function hide() {
    clearTimeout(showTimer);
    if (!current) return;
    if (current.dataset.tipDescribed) {
      current.removeAttribute('aria-describedby');
      delete current.dataset.tipDescribed;
    }
    current = null;
    tip.classList.remove('is-visible');
    warmUntil = performance.now() + 500;
  }

  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const el = e.target.closest?.('[data-tooltip]');
    if (!el || el === current) return;
    clearTimeout(showTimer);
    showTimer = setTimeout(() => show(el), performance.now() < warmUntil ? 0 : 420);
  });
  document.addEventListener('pointerout', (e) => {
    const el = e.target.closest?.('[data-tooltip]');
    if (!el || el.contains(e.relatedTarget)) return;
    clearTimeout(showTimer);
    if (current === el) hide();
  });
  document.addEventListener('focusin', (e) => {
    const el = e.target.closest?.('[data-tooltip]');
    if (el && el.matches(':focus-visible')) show(el);
  });
  document.addEventListener('focusout', (e) => {
    if (current && current === e.target.closest?.('[data-tooltip]')) hide();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
  document.addEventListener('pointerdown', hide);
  window.addEventListener('scroll', hide, { passive: true, capture: true });
  document.addEventListener('dm:toplayer', () => { if (current) show(current); });

  instance = {
    refresh(el) {
      if (current !== el) return;
      text.textContent = el.dataset.tooltip;
      position(el);
    },
    hide,
  };
  return instance;
}

// Call after changing an element's data-tooltip while it may be showing.
export function refreshTooltip(el) { instance?.refresh(el); }
