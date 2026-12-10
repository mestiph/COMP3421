// Animated accordions built on native <details>/<summary>, so they still work
// (instantly) without JavaScript or with reduced motion.
//   <details class="accordion"><summary>…<span class="acc-icon"></span></summary>
//     <div class="accordion__content">…</div></details>
import { reduceMotion, EASE } from '../motion.js';

export function initAccordions(root) {
  for (const d of root.querySelectorAll('details.accordion:not([data-acc])')) {
    d.dataset.acc = '1';
    const summary = d.querySelector('summary');
    const content = d.querySelector('.accordion__content');
    let anim = null;

    summary.addEventListener('click', (e) => {
      if (reduceMotion() || !content) return; // let the browser toggle instantly
      e.preventDefault();
      // Open (or opening) -> close. Closed (or closing) -> open.
      const shouldClose = d.open && !d.classList.contains('is-closing');
      const from = content.getBoundingClientRect().height; // current height, even mid-animation
      if (anim) { anim.cancel(); anim = null; }
      if (shouldClose) {
        d.classList.add('is-closing');
        anim = content.animate([{ height: `${from}px`, opacity: 1 }, { height: '0px', opacity: 0 }],
          { duration: 320, easing: EASE });
        anim.onfinish = () => { d.open = false; d.classList.remove('is-closing'); anim = null; };
      } else {
        const wasOpen = d.open;
        d.classList.remove('is-closing');
        d.open = true;
        const to = content.offsetHeight;
        anim = content.animate([{ height: `${wasOpen ? from : 0}px`, opacity: wasOpen ? 1 : 0 }, { height: `${to}px`, opacity: 1 }],
          { duration: 420, easing: EASE });
        anim.onfinish = () => { anim = null; };
      }
    });
  }
}
