// The sauce trail: a thick, tapering brush stroke that follows the pointer and
// retracts when you stop — DishMark's take on the paint-stroke cursor in the
// reference.
//
// It only appears inside one section (the "Why DishMark" statement on the home
// page), drawn on a canvas BEHIND that section's text, so it never covers
// anything you need to read or click. Points are kept in the section's own
// coordinates, so the stroke stays on the page if you scroll while it fades.
//
// Off on touch screens and when the user prefers reduced motion.
import { finePointer, reduceMotion } from '../motion.js';

const LIFE = 620;        // ms a point stays on screen
const WIDTH = 26;        // px at the head
const MAX_POINTS = 90;

// Adds the trail to `zone` and returns a cleanup function.
export function attachTrail(zone, { color = '#E5231B' } = {}) {
  if (!zone || !finePointer() || reduceMotion()) return () => {};
  const canvas = document.createElement('canvas');
  canvas.className = 'trail';
  canvas.setAttribute('aria-hidden', 'true');
  zone.prepend(canvas);
  const ctx = canvas.getContext('2d');

  let dpr = 1;
  let w = 0;
  let h = 0;
  const pts = [];
  let head = null;
  let target = null;
  let raf = 0;

  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

  function draw() {
    ctx.clearRect(0, 0, w, h);
    const n = pts.length;
    if (n < 2) return;
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Each segment is drawn on its own so the width can taper toward the tail.
    for (let i = 1; i < n; i++) {
      const p0 = pts[i - 1];
      const p1 = pts[i];
      const k = i / (n - 1);
      ctx.lineWidth = WIDTH * Math.pow(k, 0.6) + 1.5;
      const a = mid(pts[i - 2] || p0, p0);
      const b = mid(p0, p1);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(p0.x, p0.y, b.x, b.y);
      ctx.stroke();
    }
  }

  // Size the drawing buffer to the canvas's CSS box (the whole section).
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(zone);
  resize();

  function frame(now) {
    raf = 0;
    if (target) {
      if (!head) head = { ...target };
      head.x += (target.x - head.x) * 0.38;
      head.y += (target.y - head.y) * 0.38;
      const last = pts[pts.length - 1];
      if (!last || Math.hypot(head.x - last.x, head.y - last.y) > 1.5) pts.push({ x: head.x, y: head.y, t: now });
    }
    while (pts.length && now - pts[0].t > LIFE) pts.shift();
    while (pts.length > MAX_POINTS) pts.shift();
    draw();
    const chasing = target && head && Math.hypot(target.x - head.x, target.y - head.y) > 0.5;
    if (pts.length > 1 || chasing) raf = requestAnimationFrame(frame);
  }
  const schedule = () => { if (!raf) raf = requestAnimationFrame(frame); };

  const onMove = (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = zone.getBoundingClientRect();
    target = { x: e.clientX - r.left, y: e.clientY - r.top };
    schedule();
  };
  // Leaving the section lets the stroke retract; coming back starts a new one.
  const onLeave = () => { target = null; head = null; schedule(); };
  zone.addEventListener('pointermove', onMove, { passive: true });
  zone.addEventListener('pointerleave', onLeave);

  return () => {
    zone.removeEventListener('pointermove', onMove);
    zone.removeEventListener('pointerleave', onLeave);
    ro.disconnect();
    if (raf) cancelAnimationFrame(raf);
    canvas.remove();
  };
}
