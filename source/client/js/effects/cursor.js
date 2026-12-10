// Custom cursor: a red "multiplayer" arrow (like the design-tool cursors in the
// reference) that leans into the direction you move, plus a name-tag label on
// things you can act on ("Open", "Save", "Drag", "Upload").
// Mouse/trackpad only; touch screens and text fields keep the system cursor.
import { finePointer, reduceMotion, clamp, lerp } from '../motion.js';

export function initCursor() {
  if (!finePointer()) return;

  const layer = document.createElement('div');
  layer.className = 'cursor-layer';
  layer.setAttribute('aria-hidden', 'true');
  // A popover lives in the browser's top layer, so the cursor also draws above
  // open dialogs. It is re-raised whenever a dialog opens (dm:toplayer).
  const canPopover = typeof layer.showPopover === 'function';
  if (canPopover) layer.setAttribute('popover', 'manual');
  layer.innerHTML = `<div class="cursor is-hidden">
    <svg class="cursor__arrow" viewBox="0 0 28 28" focusable="false"><path d="M4 3l19.5 8.4-8.6 2.7L11.4 23.5z"/></svg>
    <span class="cursor__label"></span>
  </div>`;
  document.body.append(layer);
  const raise = () => {
    if (!canPopover) return;
    try { if (layer.matches(':popover-open')) layer.hidePopover(); layer.showPopover(); } catch { /* ignore */ }
  };
  raise();
  document.addEventListener('dm:toplayer', raise);
  document.documentElement.classList.add('has-cursor');

  const cur = layer.firstElementChild;
  const label = cur.querySelector('.cursor__label');
  let x = -200;
  let y = -200;
  let lastX = x;
  let rot = 0;
  let raf = 0;
  let hidden = true;
  let heldPointer = null;

  const setHidden = (h) => {
    if (h === hidden) return;
    hidden = h;
    cur.classList.toggle('is-hidden', h);
  };

  function tick() {
    raf = 0;
    const vx = x - lastX;
    lastX = x;
    // Lean the arrow with horizontal speed, then settle back (mouse-follow rotation).
    const goal = reduceMotion() ? 0 : clamp(vx * 1.6, -30, 30);
    rot = lerp(rot, goal, 0.22);
    cur.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${rot.toFixed(2)}deg)`;
    if (Math.abs(rot) > 0.08 || Math.abs(goal) > 0.08) raf = requestAnimationFrame(tick);
  }

  const TEXT = 'input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]):not([type=submit]), textarea, select, [contenteditable="true"]';
  const ACTIONABLE = 'a, button, [role="tab"], [role="button"], [role="checkbox"], label, summary, input[type=checkbox], input[type=radio], input[type=file]';

  function updateState(t) {
    if (!t || !t.closest) return;
    cur.classList.toggle('is-text', !!t.closest(TEXT));
    const tagged = t.closest('[data-cursor]');
    const text = tagged ? tagged.dataset.cursor : '';
    if (label.textContent !== text) label.textContent = text;
    cur.classList.toggle('has-label', !!text);
    cur.classList.toggle('is-link', !text && !!t.closest(ACTIONABLE));
    const surface = t.closest('[data-surface]')?.dataset.surface || 'light';
    if (cur.dataset.surface !== surface) cur.dataset.surface = surface;
  }

  function moveCursor(e) {
    if (e.pointerType !== 'mouse') { setHidden(true); return; }
    x = e.clientX;
    y = e.clientY;
    setHidden(false);
    updateState(e.target);
    if (!raf) raf = requestAnimationFrame(tick);
  }

  const endHold = (e) => {
    if (e.pointerId !== heldPointer) return;
    heldPointer = null;
    moveCursor(e);
    cur.classList.remove('is-held', 'is-down');
  };
  window.addEventListener('pointermove', (e) => {
    if (e.pointerId === heldPointer && !(e.buttons & 1)) endHold(e);
    else moveCursor(e);
  }, { passive: true });
  // Label text can change under a still pointer (e.g. "Save" -> "Saved").
  document.addEventListener('dm:cursor-refresh', () => updateState(document.elementFromPoint(x, y)));
  document.addEventListener('pointerdown', (e) => {
    cur.classList.add('is-down');
    if (e.pointerType === 'mouse' && e.button === 0 && e.target.closest?.('[data-hide-cursor-on-hold]')) {
      heldPointer = e.pointerId;
      cur.classList.add('is-held');
    }
  });
  document.addEventListener('pointerup', () => cur.classList.remove('is-down'));
  window.addEventListener('pointerup', endHold, true);
  window.addEventListener('pointercancel', (e) => {
    if (e.pointerId !== heldPointer) return;
    setHidden(true);
    heldPointer = null;
    cur.classList.remove('is-held', 'is-down');
  }, true);
  document.documentElement.addEventListener('pointerleave', () => setHidden(true));
  window.addEventListener('blur', () => {
    setHidden(true);
    heldPointer = null;
    cur.classList.remove('is-held', 'is-down');
  });
}
