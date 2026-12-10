// Shared motion helpers. Every effect in DishMark goes through these so the
// whole app follows one rule set:
//   - prefers-reduced-motion: no movement, just instant state changes
//   - touch screens: no hover-only effects (tilt, magnet, custom cursor)
//   - one easing curve family, so everything moves with the same "feel"

const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
const fineQuery = window.matchMedia('(hover: hover) and (pointer: fine)');

export const reduceMotion = () => reducedQuery.matches;
export const finePointer = () => fineQuery.matches;

export const EASE = 'cubic-bezier(0.2, 0.7, 0.2, 1)';        // default: quick out, soft landing
export const EASE_BACK = 'cubic-bezier(0.34, 1.56, 0.64, 1)'; // playful overshoot

export const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
export const lerp = (a, b, t) => a + (b - a) * t;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---- Layout animation (FLIP) ------------------------------------------------
// Records where every [data-flip] child sits, runs `mutate` (which re-renders),
// then animates each item from its old spot to its new one. New items fade up
// in a short stagger. Keys (data-flip="r12") let re-created elements match.
export function flip(container, mutate, { selector = '[data-flip]', duration = 520, stagger = 35 } = {}) {
  const first = new Map();
  for (const el of container.querySelectorAll(selector)) first.set(el.dataset.flip, el.getBoundingClientRect());
  mutate();
  if (reduceMotion()) return;
  let entering = 0;
  for (const el of container.querySelectorAll(selector)) {
    const before = first.get(el.dataset.flip);
    if (before) {
      const after = el.getBoundingClientRect();
      const dx = before.left - after.left;
      const dy = before.top - after.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration, easing: EASE });
    } else {
      el.animate(
        [{ opacity: 0, transform: 'translateY(28px) scale(0.98)' }, { opacity: 1, transform: 'none' }],
        { duration: 560, delay: Math.min(entering++, 10) * stagger, easing: EASE, fill: 'backwards' },
      );
    }
  }
}

// Fades an element out, removes it, and slides its siblings into the gap.
export async function removeWithFlip(container, el) {
  if (!reduceMotion()) {
    await el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(0.9)' }],
      { duration: 240, easing: EASE, fill: 'forwards' }).finished.catch(() => {});
  }
  flip(container, () => el.remove());
}

// ---- Error feedback -----------------------------------------------------------
export function shake(el) {
  if (!el) return;
  if (reduceMotion()) {
    el.classList.add('is-error-flash');
    setTimeout(() => el.classList.remove('is-error-flash'), 700);
    return;
  }
  el.animate(
    [0, -10, 9, -7, 5, -3, 0].map((x) => ({ transform: `translateX(${x}px)` })),
    { duration: 480, easing: 'cubic-bezier(.36,.07,.19,.97)' },
  );
}

// ---- Success feedback ---------------------------------------------------------
// Turns a button into a ticked "Saved" state, waits, then (optionally) restores it.
const CHECK = '<svg class="check-draw" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
export function succeed(button, label = 'Saved', { hold = 750, restore = true } = {}) {
  if (!button) return Promise.resolve();
  const original = button.innerHTML;
  const width = button.offsetWidth;
  button.classList.remove('is-busy');
  button.removeAttribute('aria-busy');
  button.disabled = true;
  button.style.minWidth = `${width}px`;
  button.classList.add('is-success');
  button.innerHTML = `${CHECK}<span>${esc(label)}</span>`;
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve();
      if (!restore) return;
      setTimeout(() => {
        if (!button.isConnected) return;
        button.classList.remove('is-success');
        button.innerHTML = original;
        button.disabled = false;
        button.style.minWidth = '';
      }, 900);
    }, reduceMotion() ? 250 : hold);
  });
}

// A small splash of sauce-coloured dots, e.g. when a recipe is saved.
export function burst(x, y, { count = 14 } = {}) {
  if (reduceMotion()) return;
  const layer = document.createElement('div');
  layer.className = 'burst';
  layer.setAttribute('aria-hidden', 'true');
  layer.style.left = `${x}px`;
  layer.style.top = `${y}px`;
  document.body.append(layer);
  for (let i = 0; i < count; i++) {
    const dot = document.createElement('span');
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
    const dist = 26 + Math.random() * 38;
    const size = 4 + Math.random() * 8;
    dot.style.width = `${size}px`;
    dot.style.height = `${size}px`;
    if (i % 4 === 3) dot.classList.add('is-navy');
    layer.append(dot);
    dot.animate([
      { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
      { transform: `translate(calc(-50% + ${Math.cos(angle) * dist}px), calc(-50% + ${Math.sin(angle) * dist}px)) scale(0.01)`, opacity: 0.2 }, // not 0: see spawnRipple
    ], { duration: 560 + Math.random() * 300, easing: 'cubic-bezier(.1,.8,.3,1)', fill: 'forwards' });
  }
  setTimeout(() => layer.remove(), 1000);
}

// ---- Text reveal ----------------------------------------------------------------
// Wraps every word in two spans so CSS can slide words up from behind a mask,
// one after another ("Most sites get / looked at."). Built with DOM nodes, never
// innerHTML, so user-written titles stay plain text.
export function splitWords(el, { delay = 0 } = {}) {
  if (!el || el.dataset.split) return el;
  el.dataset.split = '1';
  let i = 0;
  const walk = (node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === Node.TEXT_NODE) {
        const frag = document.createDocumentFragment();
        for (const part of child.textContent.split(/(\s+)/)) {
          if (!part) continue;
          if (/^\s+$/.test(part)) { frag.append(document.createTextNode(' ')); continue; }
          const outer = document.createElement('span');
          outer.className = 'word';
          const inner = document.createElement('span');
          inner.className = 'word__inner';
          inner.textContent = part;
          inner.style.setProperty('--i', i++);
          outer.append(inner);
          frag.append(outer);
        }
        child.replaceWith(frag);
      } else if (child.nodeType === Node.ELEMENT_NODE && !child.matches('svg, .no-split')) {
        walk(child);
      }
    }
  };
  walk(el);
  el.style.setProperty('--d', `${delay}ms`);
  el.classList.add('split');
  return el;
}

// Adds .is-in to [data-reveal] elements when they scroll into view (once).
export function observeReveals(root = document) {
  const els = [...root.querySelectorAll('[data-reveal]:not(.is-in)')];
  if (!els.length) return () => {};
  if (reduceMotion() || !('IntersectionObserver' in window)) {
    els.forEach((el) => el.classList.add('is-in'));
    return () => {};
  }
  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-in');
        io.unobserve(entry.target);
      }
    }
  }, { threshold: 0.15, rootMargin: '0px 0px -8% 0px' });
  els.forEach((el) => io.observe(el));
  return () => io.disconnect();
}

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
