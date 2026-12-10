// Pointer-driven effects, all fed by ONE pointermove listener and one
// requestAnimationFrame loop so they stay in sync and cheap:
//
//   [data-magnetic]        a slight pull toward the pointer, only when it is on or
//                          right next to the button. Used on two buttons only (the
//                          hero's "Browse recipes" and the footer's "Add a recipe").
//   [data-tilt]            cards tilt in 3D; a glare spot follows the pointer
//   [data-spot]            sections get --mx/--my so CSS can light up around the pointer
//   [data-follow-tilt="9"] photos turn in 3D to "look at" the pointer (max 9°)
//
// Ripple (press feedback) works for every pointer type and the keyboard.
import { reduceMotion, finePointer, clamp, lerp } from '../motion.js';

const RIPPLE_HOSTS = '.btn, .chip, .seg__opt, .tab, .icon-btn, .nav-link, .drawer__link, .dropdown__item, [data-ripple]';

function spawnRipple(host, x, y) {
  if (reduceMotion() || host.disabled) return;
  const r = host.getBoundingClientRect();
  const size = Math.max(r.width, r.height) * 2.4;
  const s = document.createElement('span');
  s.className = 'ripple';
  s.setAttribute('aria-hidden', 'true');
  s.style.width = `${size}px`;
  s.style.height = `${size}px`;
  s.style.left = `${x - r.left - size / 2}px`;
  s.style.top = `${y - r.top - size / 2}px`;
  host.append(s);
  // Never exactly scale(0): an animated layer that can't be inverted at the moment a
  // page transition takes its snapshot can blank the old page on high-density screens.
  s.animate([{ transform: 'scale(0.01)', opacity: 0.32 }, { transform: 'scale(1)', opacity: 0 }],
    { duration: 700, easing: 'cubic-bezier(.2,.7,.2,1)' }).finished.then(() => s.remove(), () => s.remove());
}

function initRipple() {
  document.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const host = e.target.closest?.(RIPPLE_HOSTS);
    if (host) spawnRipple(host, e.clientX, e.clientY);
  });
  // Keyboard activation (Enter/Space produce a click with detail 0): ripple from the centre.
  document.addEventListener('click', (e) => {
    if (e.detail !== 0) return;
    const host = e.target.closest?.(RIPPLE_HOSTS);
    if (!host) return;
    const r = host.getBoundingClientRect();
    spawnRipple(host, r.left + r.width / 2, r.top + r.height / 2);
  });
}

export function initPointerEffects() {
  initRipple();
  if (!finePointer() || reduceMotion()) return;

  let mx = -1e4;
  let my = -1e4;
  let target = null;
  let raf = 0;
  let tiltEl = null;
  let spotEl = null;

  const schedule = () => { if (!raf) raf = requestAnimationFrame(frame); };

  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    mx = e.clientX;
    my = e.clientY;
    target = e.target;
    schedule();
  }, { passive: true });
  window.addEventListener('scroll', schedule, { passive: true });

  function frame() {
    raf = 0;
    updateTilt();
    updateSpot();
    updateMagnets();
    const moving = updateFollowers();
    if (moving) schedule();
  }

  // ---- Tilt card + cursor spotlight (glare) ----
  function resetTilt(el) {
    el.classList.remove('is-tilting');
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
  }
  function updateTilt() {
    const card = target?.closest?.('[data-tilt]') || null;
    if (card !== tiltEl) {
      if (tiltEl) resetTilt(tiltEl);
      tiltEl = card;
    }
    if (!card || !card.isConnected) return;
    // Measure the untransformed parent so the tilt itself doesn't feed back.
    const r = (card.parentElement || card).getBoundingClientRect();
    const px = clamp((mx - r.left) / r.width, 0, 1);
    const py = clamp((my - r.top) / r.height, 0, 1);
    const max = Number(card.dataset.tilt) || 8;
    card.style.setProperty('--rx', `${((0.5 - py) * max).toFixed(2)}deg`);
    card.style.setProperty('--ry', `${((px - 0.5) * max * 1.25).toFixed(2)}deg`);
    card.style.setProperty('--px', `${(px * 100).toFixed(1)}%`);
    card.style.setProperty('--py', `${(py * 100).toFixed(1)}%`);
    card.classList.add('is-tilting');
  }

  // ---- Pointer-reactive sections (hero checker reveal) ----
  function updateSpot() {
    const el = target?.closest?.('[data-spot]') || null;
    if (el !== spotEl) {
      spotEl?.classList.remove('is-spot');
      spotEl = el;
    }
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${(mx - r.left).toFixed(1)}px`);
    el.style.setProperty('--my', `${(my - r.top).toFixed(1)}px`);
    el.classList.add('is-spot');
  }

  // ---- Magnetic buttons: a few pixels of pull, within a small margin of the button ----
  const MAG_MARGIN = 12;   // px around the button where the pull starts
  const MAG_MAX_X = 6;     // px
  const MAG_MAX_Y = 4;     // px
  function setMagnet(el, x, y, on) {
    el.dmMag = { x, y };
    el.style.setProperty('--mag-x', `${x.toFixed(1)}px`);
    el.style.setProperty('--mag-y', `${y.toFixed(1)}px`);
    el.classList.toggle('is-magnet', on);
  }
  function updateMagnets() {
    for (const el of document.querySelectorAll('[data-magnetic]')) {
      const r = el.getBoundingClientRect();
      if (!r.width) continue;
      const off = el.dmMag || { x: 0, y: 0 };
      // The button's resting box (without the current pull)
      const left = r.left - off.x;
      const top = r.top - off.y;
      const near = mx > left - MAG_MARGIN && mx < left + r.width + MAG_MARGIN
        && my > top - MAG_MARGIN && my < top + r.height + MAG_MARGIN;
      if (near) {
        const dx = mx - (left + r.width / 2);
        const dy = my - (top + r.height / 2);
        setMagnet(el, clamp(dx * 0.12, -MAG_MAX_X, MAG_MAX_X), clamp(dy * 0.16, -MAG_MAX_Y, MAG_MAX_Y), true);
      } else if (off.x || off.y) setMagnet(el, 0, 0, false);
    }
  }

  // ---- Mouse-follow rotation: photos turn to "look at" the pointer ----
  function updateFollowers() {
    let moving = false;
    const vh = window.innerHeight;
    const vw = window.innerWidth;
    for (const el of document.querySelectorAll('[data-follow-tilt]')) {
      const r = (el.parentElement || el).getBoundingClientRect();
      if (r.bottom < -50 || r.top > vh + 50 || !r.width) continue;
      const st = el.dmFollow || (el.dmFollow = { rx: 0, ry: 0 });
      const max = Number(el.dataset.followTilt) || 9;
      const gx = clamp((mx - (r.left + r.width / 2)) / (vw / 2), -1, 1);
      const gy = clamp((my - (r.top + r.height / 2)) / (vh / 2), -1, 1);
      st.ry = lerp(st.ry, gx * max, 0.08);
      st.rx = lerp(st.rx, -gy * max * 0.7, 0.08);
      el.style.setProperty('--look-x', `${st.rx.toFixed(2)}deg`);
      el.style.setProperty('--look-y', `${st.ry.toFixed(2)}deg`);
      if (Math.abs(gx * max - st.ry) > 0.05 || Math.abs(-gy * max * 0.7 - st.rx) > 0.05) moving = true;
    }
    return moving;
  }
}
