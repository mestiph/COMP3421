// Featured carousel: full-width panels with
//   - previous/next buttons, a numbered counter and dots
//   - mouse dragging: the panels follow the pointer, a short drag or a flick moves
//     on to the next panel, and pulling past either end gives a little. Touch keeps
//     the browser's own swiping and snapping.
//   - every change glides into place, whether from a drag, the buttons, the dots or
//     the arrow keys (a throw carries on at the speed it was thrown)
//   - a scroll-linked depth effect: the big number and the photo drift at
//     different speeds as a panel slides (CSS reads --p, -1..1)
// No autoplay: motion only happens when the user asks for it.
import { reduceMotion, clamp, EASE } from '../motion.js';

const DRAG_START = 6;    // px of movement before a press becomes a drag
const COMMIT = 0.1;      // drag this share of a panel and it moves on when released
const FLICK = 0.35;      // px/ms: a release at least this fast moves on, however short the drag
const SAMPLE_MS = 100;   // how much recent movement the release speed is measured over

const easeOut = (k) => 1 - Math.pow(1 - k, 3);
const easeInOut = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
// Pulling past the first or last panel: the panels give, less and less (at most 140px).
const give = (over) => Math.sign(over) * 140 * (1 - Math.exp(-Math.abs(over) / 420));

export function initCarousel(root) {
  const track = root.querySelector('.carousel__track');
  const slides = [...track.querySelectorAll('.slide')];
  if (!slides.length) return () => {};
  const prevBtn = root.querySelector('[data-prev]');
  const nextBtn = root.querySelector('[data-next]');
  const dots = [...root.querySelectorAll('[data-dot]')];
  const counter = root.querySelector('[data-current]');
  const last = slides.length - 1;

  let active = -1;        // the panel the counter and dots show
  let raf = 0;            // pending depth-effect update
  let glideRaf = 0;       // running glide
  let rubber = 0;         // how far the panels are pulled past an end (px)
  let drag = null;
  let suppressClick = false;

  const step = () => (slides.length > 1 ? slides[1].offsetLeft - slides[0].offsetLeft : track.clientWidth) || 1;
  const leftOf = (i) => slides[i].offsetLeft - slides[0].offsetLeft;

  function setActive(i) {
    if (i === active) return;
    const dir = Math.sign(i - active);
    const first = active < 0;
    active = i;
    if (counter) {
      counter.textContent = String(i + 1).padStart(2, '0');
      // the number rolls in from the direction you are going
      if (!first && !reduceMotion()) {
        counter.animate([{ transform: `translateY(${dir * 60}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }],
          { duration: 380, easing: EASE });
      }
    }
    dots.forEach((d, k) => d.setAttribute('aria-current', k === i ? 'true' : 'false'));
    if (prevBtn) prevBtn.disabled = i === 0;
    if (nextBtn) nextBtn.disabled = i === last;
  }

  function setRubber(px) {
    rubber = px;
    track.style.setProperty('--rubber', `${px.toFixed(1)}px`);
  }

  // Depth effect from the scroll position; the counter follows the panel in view
  // unless a glide is already heading somewhere.
  function update() {
    raf = 0;
    const pos = track.scrollLeft / step();
    slides.forEach((slide, k) => slide.style.setProperty('--p', clamp(k - pos, -1, 1).toFixed(3)));
    if (!glideRaf) setActive(clamp(Math.round(pos), 0, last));
  }
  const schedule = () => { if (!raf) raf = requestAnimationFrame(update); };

  // ---- Glide to a panel -----------------------------------------------------------
  // Scroll snapping is off while gliding (is-gliding) and comes back once the panel
  // sits exactly on its snap point, so nothing jumps at the end.
  function endGlide() {
    glideRaf = 0;
    track.classList.remove('is-gliding');
  }
  function stopGlide() {
    if (!glideRaf) return;
    cancelAnimationFrame(glideRaf);
    endGlide();
    setRubber(0);
  }
  function glide(i, { velocity = 0, thrown = false } = {}) {
    if (glideRaf) cancelAnimationFrame(glideRaf);
    const target = clamp(i, 0, last);
    setActive(target);
    const from = track.scrollLeft;
    const dist = leftOf(target) - from;
    const pulled = rubber;
    if (reduceMotion() || (Math.abs(dist) < 1 && Math.abs(pulled) < 1)) {
      track.scrollLeft = from + dist;
      setRubber(0);
      endGlide();
      update();
      return;
    }
    let duration;
    let ease = easeInOut;
    if (thrown) {
      // Carry on from the drag: an ease-out starts at 3x its average speed, so this
      // duration makes the panel leave the pointer at the speed it was thrown.
      ease = easeOut;
      const speed = Math.abs(velocity);
      duration = speed > 0.05 && Math.sign(dist) === -Math.sign(velocity)
        ? clamp((3 * Math.abs(dist)) / speed, 260, 650)
        : clamp(320 + Math.abs(dist) * 0.2, 340, 620);
    } else {
      duration = clamp(420 + Math.abs(dist) * 0.12, 480, 820);
    }
    track.classList.add('is-gliding');
    const t0 = performance.now();
    const frame = (now) => {
      const k = clamp((now - t0) / duration, 0, 1);
      const e = ease(k);
      track.scrollLeft = from + dist * e;
      setRubber(pulled * (1 - e));
      if (k < 1) {
        glideRaf = requestAnimationFrame(frame);
        update();
      } else {
        endGlide();
        update();
      }
    };
    glideRaf = requestAnimationFrame(frame);
  }

  track.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  // A sideways trackpad swipe or a finger taking over stops a glide where it is.
  track.addEventListener('wheel', (e) => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) stopGlide(); }, { passive: true });
  track.addEventListener('touchstart', stopGlide, { passive: true });

  prevBtn?.addEventListener('click', () => glide(active - 1));
  nextBtn?.addEventListener('click', () => glide(active + 1));
  dots.forEach((d, k) => d.addEventListener('click', () => glide(k)));
  track.addEventListener('keydown', (e) => {
    if (e.target !== track) return;
    const to = { ArrowRight: active + 1, ArrowLeft: active - 1, Home: 0, End: last }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    glide(to);
  });

  // ---- Mouse drag ----------------------------------------------------------------
  track.addEventListener('dragstart', (e) => e.preventDefault());
  track.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    stopGlide();
    const now = performance.now();
    drag = {
      x: e.clientX,
      left: track.scrollLeft,
      start: clamp(Math.round(track.scrollLeft / step()), 0, last),
      moved: false,
      samples: [[now, e.clientX]],
    };
  });
  const onMove = (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved) {
      if (Math.abs(dx) <= DRAG_START) return;
      drag.moved = true;
      track.classList.add('is-dragging');
    }
    const now = performance.now();
    drag.samples.push([now, e.clientX]);
    while (drag.samples.length > 2 && now - drag.samples[0][0] > SAMPLE_MS) drag.samples.shift();
    const want = drag.left - dx;
    const max = leftOf(last);
    track.scrollLeft = clamp(want, 0, max);
    setRubber(-give(want < 0 ? want : Math.max(0, want - max)));
  };
  const onUp = (e) => {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (!d.moved) return;
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 50);
    // Release speed (px/ms, negative = moving left), zero if the pointer had stopped.
    const now = performance.now();
    const [t0, x0] = d.samples[0];
    const lastMove = d.samples[d.samples.length - 1][0];
    const velocity = now - t0 > 0 && now - lastMove < SAMPLE_MS ? (e.clientX - x0) / (now - t0) : 0;
    const pos = track.scrollLeft / step();
    let target;
    if (Math.abs(velocity) > FLICK) target = velocity < 0 ? Math.floor(pos) + 1 : Math.ceil(pos) - 1;
    else {
      const moved = pos - d.start;
      target = Math.abs(moved) < COMMIT ? d.start : Math.round(pos + Math.sign(moved) * (0.5 - COMMIT));
    }
    glide(target, { velocity, thrown: true });   // sets is-gliding before snapping comes back
    track.classList.remove('is-dragging');
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  // A drag that ends over a link must not open it.
  track.addEventListener('click', (e) => {
    if (suppressClick) { e.preventDefault(); e.stopPropagation(); }
  }, true);

  update();
  return () => {
    cancelAnimationFrame(raf);
    if (glideRaf) cancelAnimationFrame(glideRaf);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    window.removeEventListener('resize', schedule);
  };
}
