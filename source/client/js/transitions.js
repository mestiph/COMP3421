// Page transitions (View Transitions API). Which one plays depends on what you did:
//
//   photo   Opening a recipe, or going back from one: its photo flies between the
//           two pages and keeps its rounded corners, while the rest of the page
//           recedes and the new one rises into place.
//   ink     Pressing a button (New recipe, Log in, Save…): the new page grows out of
//           that button in a circle, led by a red rim.
//   liquid  Anything else: a red wave sweeps across from the top right to the bottom
//           left and the new page follows it in. Going back runs it the other way.
//
// The router puts vt-photo / vt-ink / vt-liquid on <html> so effects.css can style
// what needs no measuring. The shapes below depend on the window size, so they are
// built here and played on the transition's pseudo-elements once it is ready.

export const TRANSITION_CLASSES = ['vt-photo', 'vt-ink', 'vt-liquid'];

const FRAMES = 24;        // keyframes per shape animation (the browser interpolates between)
const EDGE_POINTS = 28;   // points along the liquid wave's edge
const PHOTO_MS = 600;     // keep in step with ::view-transition-group(recipe-media) in effects.css
const PHOTO_EASE = 'cubic-bezier(.2, .7, .2, 1)';

const easeInOut = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const px = (n) => `${n.toFixed(1)}px`;
const now = () => performance.now();

// ---- Remember the last button pressed ------------------------------------------
// Logging in, saving a recipe or creating a collection navigates from code once
// the server answers, so the click itself is long gone. The ink transition still
// starts from the button that was pressed, if that was in the last few seconds.
let press = null;
const PRESSABLE = '.btn, button, [role="menuitem"]';
const centre = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
const note = (el, x, y) => { press = { el, x, y, at: now() }; };
document.addEventListener('pointerdown', (e) => {
  const el = e.target.closest?.(PRESSABLE);
  if (el) note(el, e.clientX, e.clientY);
}, true);
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const el = e.target.closest?.(PRESSABLE);
  if (el) note(el, ...centre(el));
}, true);
document.addEventListener('submit', (e) => {
  const el = e.submitter || e.target.querySelector('[type="submit"]');
  if (el) note(el, ...centre(el));
}, true);

export function takePress(maxAge = 5000) {
  const p = press;
  press = null;
  return p && now() - p.at < maxAge ? p : null;
}

// ---- Choose -----------------------------------------------------------------------
//   photo: a recipe photo is about to fly between the pages
//   pop:   Back/Forward
//   link:  the link that was clicked (if any)
//   press: the button pressed just before a navigation made by code (log in, save…)
export function chooseTransition({ photo, pop, link, press: pressed }) {
  if (photo) return { kind: 'photo' };
  if (pop) return { kind: 'liquid', back: true };
  const btn = link ? link.closest?.('.btn') : pressed?.el;
  if (btn?.isConnected) {
    const r = btn.getBoundingClientRect();
    if (r.width) { const [x, y] = centre(btn); return { kind: 'ink', x, y }; }
  }
  if (pressed && !link) return { kind: 'ink', x: pressed.x, y: pressed.y };
  return { kind: 'liquid', back: false };
}

// Animations on the transition's pseudo-elements stay attached to <html> after
// they finish (fill: both), and would then apply to the next transition's
// pseudo-elements too, so they are cancelled when each transition ends.
const playing = new Set();
function animatePseudo(pseudoElement, keyframes, duration, easing = 'linear') {
  const anim = document.documentElement.animate(keyframes, { duration, easing, fill: 'both', pseudoElement });
  playing.add(anim);
  return anim;
}
export function endTransition() {
  playing.forEach((a) => a.cancel());
  playing.clear();
}

// ---- Photo: the corners follow the photo from one page to the other (a card's
// photo is rounded only at the top, the recipe header all round). When the photo
// shrinks back into a card, the big sharp copy stays on until it has nearly
// landed, then hands over to the card's own picture.
function photo({ from, to }) {
  if (!from || !to) return;
  animatePseudo('::view-transition-image-pair(recipe-media)', [
    { borderRadius: from.radius, boxShadow: from.shadow },
    { borderRadius: to.radius, boxShadow: to.shadow },
  ], PHOTO_MS, PHOTO_EASE);
  if (to.area < from.area * 0.9) {
    animatePseudo('::view-transition-old(recipe-media)',
      [{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0, offset: 0.75 }, { opacity: 0 }], PHOTO_MS);
    animatePseudo('::view-transition-new(recipe-media)',
      [{ opacity: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1, offset: 0.75 }, { opacity: 1 }], PHOTO_MS);
  }
}

// ---- Liquid: two wavy fronts cross the screen diagonally. The old page stays
// ahead of the red front, the new page behind the page front, and the red
// background shows in the band between them.
function liquid({ back }) {
  const W = innerWidth;
  const H = innerHeight;
  const L = Math.hypot(W, H);
  // Sweep axis (top right -> bottom left, or the reverse) and the direction along the edge.
  const ax = back ? [W / L, -H / L] : [-W / L, H / L];
  const along = [H / L, W / L];
  const origin = back ? [0, H] : [W, 0];
  const V = (W * H) / L + 60;   // half-length of the edge, a little past the corners
  const A = 0.08 * L;           // wave height at its peak
  const BAND = 0.16 * L;        // how far the red runs ahead of the page at most
  const FAR = 2 * L;
  const point = (u, v) => `${px(origin[0] + u * ax[0] + v * along[0])} ${px(origin[1] + u * ax[1] + v * along[1])}`;
  const edge = (s, amp, phase) => {
    const pts = [];
    for (let i = 0; i <= EDGE_POINTS; i++) {
      const x = (i / EDGE_POINTS) * 2 - 1;
      // a rounded bulge in the middle plus a travelling ripple, so it reads as liquid
      const wave = 0.8 * Math.cos((x * Math.PI) / 2) + 0.3 * Math.sin(x * Math.PI * 1.5 + phase);
      pts.push(point(s + amp * wave, x * V));
    }
    return pts;
  };
  const oldFrames = [];
  const newFrames = [];
  for (let f = 0; f <= FRAMES; f++) {
    const t = f / FRAMES;
    const amp = A * Math.sin(Math.PI * t);
    const page = -A - 12 + (L + 2 * A + 24) * easeInOut(t);
    const red = page + BAND * Math.sin(Math.PI * t);
    const phase = t * Math.PI * 1.4;
    newFrames.push({ clipPath: `polygon(${[...edge(page, amp, phase), point(-FAR, V), point(-FAR, -V)].join(',')})` });
    oldFrames.push({ clipPath: `polygon(${[...edge(red, amp, phase + 0.7), point(L + FAR, V), point(L + FAR, -V)].join(',')})` });
  }
  animatePseudo('::view-transition-old(root)', oldFrames, 760);
  animatePseudo('::view-transition-new(root)', newFrames, 760);
}

// ---- Ink: the new page is a growing circle; the old page keeps everything
// outside a slightly larger circle, so a red rim leads the way.
function ink({ x, y }) {
  const W = innerWidth;
  const H = innerHeight;
  const R = Math.hypot(Math.max(x, W - x), Math.max(y, H - y)) + 24;
  const RIM = Math.min(110, R * 0.16);
  const oldFrames = [];
  const newFrames = [];
  for (let f = 0; f <= FRAMES; f++) {
    const t = f / FRAMES;
    const r = Math.max(0.5, R * easeInOut(t));
    const rr = Math.max(0.5, r + RIM * Math.sin(Math.PI * Math.min(1, t * 1.1)));
    newFrames.push({ clipPath: `circle(${px(r)} at ${px(x)} ${px(y)})` });
    // the whole screen minus a circle (the even-odd rule makes the hole)
    oldFrames.push({
      clipPath: `path(evenodd, 'M-4 -4 H${W + 4} V${H + 4} H-4 Z M${(x - rr).toFixed(1)} ${y.toFixed(1)} `
        + `A${rr.toFixed(1)} ${rr.toFixed(1)} 0 1 0 ${(x + rr).toFixed(1)} ${y.toFixed(1)} `
        + `A${rr.toFixed(1)} ${rr.toFixed(1)} 0 1 0 ${(x - rr).toFixed(1)} ${y.toFixed(1)} Z')`,
    });
  }
  animatePseudo('::view-transition-old(root)', oldFrames, 680);
  animatePseudo('::view-transition-new(root)', newFrames, 680);
}

// Called once the transition's pseudo-elements exist.
export function playTransition(plan) {
  try {
    if (plan.kind === 'photo') photo(plan);
    else if (plan.kind === 'liquid') liquid(plan);
    else if (plan.kind === 'ink') ink(plan);
  } catch {
    // A browser that can't animate these shapes simply shows the new page.
  }
}
