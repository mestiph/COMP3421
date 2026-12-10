// A tapering brush stroke follows the pointer and fades when you stop.
//
// It only appears inside one section (the "Why DishMark" statement on the home
// page), drawn on a canvas BEHIND that section's text, so it never covers
// anything you need to read or click. Points are kept in the section's own
// coordinates, so the stroke stays on the page if you scroll while it fades.
//
// Off on touch screens and when the user prefers reduced motion.
import { finePointer, reduceMotion } from '../motion.js';

const LIFE = 250;        // ms a point stays on screen
const WIDTH = 9;         // px at the head
const HEAD_GAP = 14;     // px along the pointer's path before the stroke ends
const MAX_POINTS = 32;

// Adds the trail to `zone` and returns a cleanup function.
export function attachTrail(zone, { color = '#E5231B' } = {}) {
  if (!zone || !finePointer() || reduceMotion()) return () => {};
  const canvas = document.createElement('canvas');
  canvas.className = 'trail';
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};
  zone.prepend(canvas);

  let w = 0;
  let h = 0;
  const pts = [];
  let pending = null;
  let raf = 0;

  function draw(now) {
    ctx.clearRect(0, 0, w, h);
    // Trim the stroke by distance so the gap follows the direction of travel,
    // without introducing a delay that grows when the pointer moves faster.
    let end = pts.length - 1;
    let gap = HEAD_GAP;
    let tip;
    for (; end > 0; end--) {
      const a = pts[end - 1];
      const b = pts[end];
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      if (length > gap) {
        const fraction = gap / length;
        tip = { x: b.x + (a.x - b.x) * fraction, y: b.y + (a.y - b.y) * fraction, t: b.t };
        break;
      }
      gap -= length;
    }
    if (!tip) return;

    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Each segment is drawn on its own so the width can taper toward the tail.
    for (let i = 1; i <= end; i++) {
      const p0 = pts[i - 1];
      const p1 = i === end ? tip : pts[i];
      const prev = pts[i - 2] || p0;
      ctx.lineWidth = Math.max(0.5, WIDTH * (1 - (now - p1.t) / LIFE));
      ctx.beginPath();
      ctx.moveTo((prev.x + p0.x) / 2, (prev.y + p0.y) / 2);
      ctx.quadraticCurveTo(p0.x, p0.y, (p0.x + p1.x) / 2, (p0.y + p1.y) / 2);
      if (i === end) ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }
  }

  // Size the drawing buffer to the canvas's CSS box (the whole section).
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(performance.now());
  }
  const ro = new ResizeObserver(resize);
  ro.observe(zone);
  resize();

  function frame(now) {
    raf = 0;
    while (pts.length && now - pts[0].t > LIFE) pts.shift();
    if (pending) {
      const rect = zone.getBoundingClientRect();
      const x = pending.clientX - rect.left;
      const y = pending.clientY - rect.top;
      pending = null;
      const last = pts[pts.length - 1];
      if (!last || x !== last.x || y !== last.y) pts.push({ x, y, t: now });
    }
    while (pts.length > MAX_POINTS) pts.shift();
    draw(now);
    if (pts.length > 1) raf = requestAnimationFrame(frame);
  }

  const onMove = (e) => {
    if (e.pointerType !== 'mouse') return;
    pending = e;
    if (!raf) raf = requestAnimationFrame(frame);
  };
  // Start a fresh stroke when the mouse returns to the section.
  const onEnter = (e) => { if (e.pointerType === 'mouse') pts.length = 0; };
  zone.addEventListener('pointermove', onMove, { passive: true });
  zone.addEventListener('pointerenter', onEnter, { passive: true });

  return () => {
    zone.removeEventListener('pointermove', onMove);
    zone.removeEventListener('pointerenter', onEnter);
    ro.disconnect();
    if (raf) cancelAnimationFrame(raf);
    canvas.remove();
  };
}
