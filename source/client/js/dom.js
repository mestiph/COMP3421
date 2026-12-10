// DOM helpers: safe HTML templating, icons, toasts, dialogs and form feedback.
import { reduceMotion, EASE, EASE_BACK, shake } from './motion.js';

// ---- Safe templating -----------------------------------------------------
// html`<p>${userText}</p>` escapes every interpolated value unless it is itself
// the result of html`` (or raw()). This is what keeps recipe titles, notes etc.
// from ever being interpreted as markup (XSS protection).
class SafeHtml {
  constructor(value) { this.value = value; }
  toString() { return this.value; }
}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (v) => String(v).replace(/[&<>"']/g, (c) => ESCAPES[c]);

// null/undefined render as nothing; booleans render as "true"/"false" so they
// work in attributes like aria-pressed="${isOn}". Use ternaries for conditionals.
function renderValue(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'boolean') return String(v);
  if (v instanceof SafeHtml) return v.value;
  if (Array.isArray(v)) return v.map(renderValue).join('');
  return escapeHtml(v);
}

export function html(strings, ...values) {
  let out = strings[0];
  values.forEach((v, i) => { out += renderValue(v) + strings[i + 1]; });
  return new SafeHtml(out);
}

// Only for trusted, developer-written markup (icons).
export const raw = (s) => new SafeHtml(s);

export function render(el, content) {
  el.innerHTML = renderValue(content);
  return el;
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// ---- Icons (inline SVG, stroke-based) ------------------------------------
const svg = (body, extra = '') => raw(`<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"${extra}>${body}</svg>`);
export const icons = {
  clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  users: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.5 3.3-5.5 6.5-5.5s5.9 2 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c2 .7 3.2 2.5 3.5 5.2"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  edit: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>'),
  trash: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  folder: svg('<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/>'),
  close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  back: svg('<path d="M19 12H5M11 6l-6 6 6 6"/>'),
  arrow: svg('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  arrowUpRight: svg('<path d="M7 17 17 7M8 7h9v9"/>'),
  arrowDown: svg('<path d="M12 5v14M6 13l6 6 6-6"/>'),
  chevronLeft: svg('<path d="M15 5l-7 7 7 7"/>'),
  chevronRight: svg('<path d="M9 5l7 7-7 7"/>'),
  chevronDown: svg('<path d="M6 9l6 6 6-6"/>'),
  camera: svg('<path d="M4 8.5A1.5 1.5 0 0 1 5.5 7H8l1.5-2h5L16 7h2.5A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z"/><circle cx="12" cy="13" r="3.5"/>'),
  screen: svg('<rect x="6" y="2.5" width="12" height="19" rx="2"/><path d="M10.5 18.5h3"/>'),
  print: svg('<path d="M7 9V3h10v6M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2"/><path d="M7 14h10v7H7z"/>'),
  grid: svg('<rect x="4" y="4" width="6.5" height="6.5" rx="1"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1"/>'),
  list: svg('<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h.5M4 12h.5M4 18h.5"/>'),
  logout: svg('<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M9 8l-4 4 4 4M5 12h11"/>'),
  user: svg('<circle cx="12" cy="8.5" r="4"/><path d="M4.5 20c1-4 4-6 7.5-6s6.5 2 7.5 6"/>'),
  star: raw('<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.3 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z"/></svg>'),
  ribbonSolid: raw('<svg viewBox="0 0 16 24" aria-hidden="true" focusable="false"><path d="M1 0h14v23l-7-5.5L1 23z"/></svg>'),
  // Morphing icons: CSS animates between their two states (see effects.css)
  searchMorph: raw(`<svg class="morph-search" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <circle class="ms-lens" cx="10.5" cy="10.5" r="6.5"/><path class="ms-handle" d="M15.5 15.5 20 20"/>
    <path class="ms-x1" d="M6 6l12 12"/><path class="ms-x2" d="M18 6 6 18"/></svg>`),
  eyeMorph: raw(`<svg class="morph-eye" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>
    <path class="me-slash" d="M4 4l16 16"/></svg>`),
  saveMorph: raw(`<svg class="morph-save" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path class="mv-ribbon" d="M6 2.5h12v19l-6-4.6-6 4.6z"/><path class="mv-check" d="M8.8 9.6l2.3 2.3 4.2-4.4"/></svg>`),
};

// Pill-button icon circle. Two copies of the glyph let CSS swap them on hover
// (the old arrow slides out, a fresh one slides in).
export const btnIcon = (name = 'arrow') => html`<span class="btn__icon btn__icon--${name}" aria-hidden="true"><span class="btn__glyph">${icons[name]}</span><span class="btn__glyph btn__glyph--next">${icons[name]}</span></span>`;

// The card ribbon: outline when not saved, filled red when saved.
export const ribbonSvg = raw(`<svg viewBox="0 0 30 50" aria-hidden="true" focusable="false">
  <path class="ribbon__shape" d="M2 -2h26v50l-13-10L2 48z"/>
</svg>`);

// ---- Formatting ----------------------------------------------------------
export function formatMinutes(mins) {
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export function formatDate(iso) {
  try {
    return new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  } catch { return ''; }
}

export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const pad2 = (n) => String(n).padStart(2, '0');
export const initials = (name = '') => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase() || '?';

// Placeholder art for recipes without a photo: initials on one of six tints.
export function placeholder(recipe) {
  const words = recipe.title.replace(/[^\p{L}\p{N}\s]/gu, '').split(/\s+/).filter(Boolean);
  const letters = (words[0]?.[0] || '?') + (words[1]?.[0] || '');
  return html`<div class="placeholder ph-${recipe.id % 6}" aria-hidden="true"><span>${letters}</span></div>`;
}

// ---- Toasts --------------------------------------------------------------
// Drawn with pathLength="1" so each can be traced in as the toast arrives.
const TOAST_ICONS = {
  success: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path pathLength="1" d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  error: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path pathLength="1" d="M12 5.5v8M12 18v.5"/></svg>',
  info: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path pathLength="1" d="M12 10.5v8M12 6v.5"/></svg>',
};
// The countdown: a ring around the close button that runs out.
const TOAST_RING = '<svg class="toast__ring" viewBox="0 0 40 40" aria-hidden="true" focusable="false">'
  + '<circle class="toast__ring-track" cx="20" cy="20" r="18.5"/><circle class="toast__ring-bar" cx="20" cy="20" r="18.5" pathLength="100"/></svg>';

function dismissToast(el, dir = 0) {
  if (!el || el.classList.contains('is-leaving')) return;
  el.classList.add('is-leaving');
  el.dmStop?.();
  if (reduceMotion()) { el.remove(); return; }
  const h = el.offsetHeight;
  const out = el.animate(
    [{ opacity: 1, transform: el.style.transform || 'none' }, { opacity: 0, transform: dir ? `translateX(${dir * 140}px)` : 'translateY(14px) scale(0.94)' }],
    { duration: 220, easing: EASE, fill: 'forwards' },
  );
  out.finished.then(() => el.animate(
    [{ height: `${h}px`, marginTop: getComputedStyle(el).marginTop }, { height: '0px', marginTop: '0px' }],
    { duration: 200, easing: EASE, fill: 'forwards' },
  ).finished).then(() => el.remove()).catch(() => el.remove());
}

// type: 'success' | 'error' | 'info'. Errors are announced assertively.
export function toast(message, { type = 'success', action, timeout = 4200 } = {}) {
  // A modal <dialog> sits in the browser's top layer, above everything else, so
  // while one is open the toast is shown inside it to stay visible.
  const openDialog = $('dialog[open]');
  let host = $('.toasts', openDialog || document);
  if (!host) {
    host = document.createElement('div');
    host.className = 'toasts';
    host.setAttribute('role', 'status');
    host.setAttribute('aria-live', 'polite');
    openDialog.append(host);
  }
  const live = $$('.toast:not(.is-leaving)', host);
  if (live.length >= 3) dismissToast(live[0]);

  const el = document.createElement('div');
  el.className = `toast toast--${type}`;
  if (type === 'error') el.setAttribute('role', 'alert');
  render(el, html`<span class="toast__badge">${raw(TOAST_ICONS[type] || TOAST_ICONS.info)}</span>
    <p class="toast__msg">${message}</p>
    ${action ? html`<a class="toast__action" href="${action.href}">${action.label}</a>` : ''}
    <button type="button" class="toast__close" aria-label="Dismiss notification">${raw(TOAST_RING)}${icons.close}</button>`);
  host.append(el);

  // Auto-dismiss timer that pauses while the pointer or focus is on the toast.
  let remaining = timeout;
  let started = performance.now();
  let timer = setTimeout(() => dismissToast(el), remaining);
  const bar = reduceMotion() ? null : $('.toast__ring-bar', el).animate(
    [{ strokeDashoffset: 0 }, { strokeDashoffset: 100 }], { duration: timeout, easing: 'linear', fill: 'forwards' },
  );
  const pause = () => { clearTimeout(timer); remaining -= performance.now() - started; bar?.pause(); };
  const resume = () => {
    started = performance.now();
    clearTimeout(timer);
    timer = setTimeout(() => dismissToast(el), Math.max(remaining, 700));
    bar?.play();
  };
  el.dmStop = () => clearTimeout(timer);
  el.addEventListener('pointerenter', pause);
  el.addEventListener('pointerleave', resume);
  el.addEventListener('focusin', pause);
  el.addEventListener('focusout', resume);
  $('.toast__close', el).addEventListener('click', () => dismissToast(el));
  $('.toast__action', el)?.addEventListener('click', () => dismissToast(el));

  // Swipe sideways to dismiss (touch or mouse drag).
  let startX = null;
  el.addEventListener('pointerdown', (e) => {
    if (e.target.closest('a, button')) return;
    startX = e.clientX;
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', (e) => {
    if (startX === null) return;
    const dx = e.clientX - startX;
    el.style.transform = `translateX(${dx}px)`;
    el.style.opacity = String(1 - Math.min(Math.abs(dx) / 240, 0.7));
  });
  const endSwipe = (e) => {
    if (startX === null) return;
    const dx = e.clientX - startX;
    startX = null;
    if (Math.abs(dx) > 90) dismissToast(el, Math.sign(dx));
    else { el.style.transform = ''; el.style.opacity = ''; }
  };
  el.addEventListener('pointerup', endSwipe);
  el.addEventListener('pointercancel', endSwipe);

  if (!reduceMotion()) {
    el.animate([{ opacity: 0, transform: 'translateY(26px) scale(0.92)' }, { opacity: 1, transform: 'none' }],
      { duration: 520, easing: EASE_BACK });
    // the badge pops in just after, then its mark is traced (never from exactly
    // scale(0): see spawnRipple in effects/pointer.js)
    $('.toast__badge', el).animate([{ transform: 'scale(0.3) rotate(-40deg)', opacity: 0 }, { transform: 'none', opacity: 1 }],
      { duration: 480, delay: 90, easing: EASE_BACK, fill: 'backwards' });
    $('.toast__badge path', el).animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }],
      { duration: 340, delay: 260, easing: EASE, fill: 'backwards' });
  }
}

// ---- Dialogs -------------------------------------------------------------
// Opens a native <dialog> (focus-trapped, Esc to close) with the given body.
// It scales in on desktop and rises as a bottom sheet on phones; closing plays
// the reverse before the dialog is removed. Returns { dialog, close }.
export function openModal({ title, body, onClose, labelledBy = 'modal-title' }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'modal';
  dialog.setAttribute('aria-labelledby', labelledBy);
  render(dialog, html`<div class="modal__inner">
    <span class="modal__grab" aria-hidden="true"></span>
    <div class="modal__head">
      <h2 id="${labelledBy}">${title}</h2>
      <button type="button" class="icon-btn modal__close" data-close aria-label="Close" data-tooltip="Close">${icons.close}</button>
    </div>
    ${body}
  </div>`);
  document.body.append(dialog);

  let closing = false;
  const finish = () => { if (dialog.open) dialog.close(); };
  const close = () => {
    if (closing || !dialog.open) return;
    closing = true;
    if (reduceMotion()) { finish(); return; }
    dialog.classList.add('is-closing');
    dialog.addEventListener('animationend', (e) => { if (e.target === dialog) finish(); });
    setTimeout(finish, 450); // safety net if the animation event never fires
  };
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog || e.target.closest('[data-close]')) close();
  });
  dialog.addEventListener('close', () => { dialog.remove(); onClose && onClose(); });

  // Drag the sheet's handle down to dismiss (phones).
  const grab = $('.modal__grab', dialog);
  let startY = null;
  grab.addEventListener('pointerdown', (e) => { startY = e.clientY; grab.setPointerCapture(e.pointerId); });
  grab.addEventListener('pointermove', (e) => {
    if (startY === null) return;
    dialog.style.transform = `translateY(${Math.max(0, e.clientY - startY)}px)`;
  });
  grab.addEventListener('pointerup', (e) => {
    if (startY === null) return;
    const dy = e.clientY - startY;
    startY = null;
    dialog.style.transform = '';
    if (dy > 90) close();
  });

  dialog.showModal();
  document.dispatchEvent(new CustomEvent('dm:toplayer'));
  return { dialog, close };
}

// Promise-based confirm. Resolves true if the user confirms.
export function confirmDialog({ title, message, confirmLabel = 'Confirm', danger = false }) {
  return new Promise((resolve) => {
    let result = false;
    const { dialog, close } = openModal({
      title,
      labelledBy: 'confirm-title',
      body: html`<p>${message}</p>
        <div class="form-actions form-actions--end">
          <button type="button" class="btn btn--ghost" data-close>Cancel</button>
          <button type="button" class="btn ${danger ? 'btn--danger-solid' : 'btn--primary'}" data-confirm>${confirmLabel}</button>
        </div>`,
      onClose: () => resolve(result),
    });
    $('[data-confirm]', dialog).addEventListener('click', () => { result = true; close(); });
    $('[data-confirm]', dialog).focus();
  });
}

// ---- Forms ---------------------------------------------------------------
// Shows { field: message } errors beside the matching inputs (by name), shakes
// the form and focuses the first invalid field. Unknown fields go to the
// form-level alert.
export function showFieldErrors(form, fields = {}, fallbackMessage = '') {
  clearFieldErrors(form);
  let first = null;
  const leftovers = [];
  for (const [name, message] of Object.entries(fields)) {
    const input = form.elements[name];
    const field = (input && (input.closest ? input : input[0])?.closest('.field')) || $(`[data-field="${name}"]`, form);
    if (!field) { leftovers.push(message); continue; }
    field.classList.add('has-error');
    const err = $('.field-error', field);
    if (err) err.textContent = message;
    const control = input && (input.focus ? input : input[0]);
    if (control) control.setAttribute('aria-invalid', 'true');
    if (!first) first = control || field;
  }
  const alert = $('.form-alert', form);
  if (alert) alert.textContent = leftovers.join(' ') || (Object.keys(fields).length ? '' : fallbackMessage);
  if (Object.keys(fields).length || (alert && alert.textContent)) shake(form.closest('[data-shake]') || form);
  // Errors inside a collapsed accordion: open it so the message is visible.
  const details = first?.closest?.('details');
  if (details && !details.open) details.open = true;
  if (first && first.focus) first.focus();
  else if (alert && alert.textContent) alert.focus?.();
}

export function clearFieldErrors(form) {
  $$('.has-error', form).forEach((f) => f.classList.remove('has-error'));
  $$('.field-error', form).forEach((e) => { e.textContent = ''; });
  $$('[aria-invalid]', form).forEach((e) => e.removeAttribute('aria-invalid'));
  const alert = $('.form-alert', form);
  if (alert) alert.textContent = '';
}

// Clears a field's error as soon as the user edits it.
export function clearErrorsOnInput(form) {
  form.addEventListener('input', (e) => {
    const f = e.target.closest('.field');
    if (f && f.classList.contains('has-error')) {
      f.classList.remove('has-error');
      const err = $('.field-error', f);
      if (err) err.textContent = '';
      e.target.removeAttribute('aria-invalid');
    }
  });
}

export function setBusy(button, busy) {
  if (!button) return;
  button.disabled = busy;
  button.classList.toggle('is-busy', busy);
  button.setAttribute('aria-busy', String(busy));
}

export function debounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

// Show/hide password toggle with a morphing eye icon.
export function passwordToggle(input) {
  const wrap = document.createElement('div');
  wrap.className = 'pw-field';
  input.replaceWith(wrap);
  wrap.append(input);
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'pw-toggle';
  btn.setAttribute('aria-pressed', 'false');
  btn.setAttribute('aria-label', 'Show password');
  btn.dataset.tooltip = 'Show password';
  btn.innerHTML = icons.eyeMorph.value;
  wrap.append(btn);
  btn.addEventListener('click', () => {
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    btn.setAttribute('aria-pressed', String(show));
    btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    btn.dataset.tooltip = show ? 'Hide password' : 'Show password';
  });
}

// Small, reusable markup helpers
export const label = (text) => html`<p class="label">${text}</p>`;
export { EASE };
