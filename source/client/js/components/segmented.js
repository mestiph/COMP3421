// Segmented control: a radio group styled as buttons, with a pill that slides
// to the chosen option (layout animation). Works without JS as plain radios.
import { html } from '../dom.js';

export const segmented = (name, legend, options, current, { iconOnly = false } = {}) => html`
  <fieldset class="seg" data-seg>
    <legend class="visually-hidden">${legend}</legend>
    <span class="seg__pill" aria-hidden="true"></span>
    ${options.map((o) => html`<label class="seg__opt" ${iconOnly ? html`data-tooltip="${o.label}"` : ''}>
      <input type="radio" name="${name}" value="${o.value}" ${o.value === current ? html`checked` : ''}>
      <span class="seg__text">${o.icon || ''}<span class="${iconOnly ? 'visually-hidden' : ''}">${o.label}</span></span>
    </label>`)}
  </fieldset>`;

export function initSegmented(root) {
  const groups = [...root.querySelectorAll('[data-seg]')];
  const observers = [];
  for (const group of groups) {
    const pill = group.querySelector('.seg__pill');
    const move = (instant) => {
      const checked = group.querySelector('input:checked');
      if (!checked) { pill.style.opacity = '0'; return; }
      const opt = checked.closest('.seg__opt');
      if (instant) pill.style.transition = 'none';
      pill.style.opacity = '1';
      pill.style.width = `${opt.offsetWidth}px`;
      pill.style.height = `${opt.offsetHeight}px`;
      pill.style.transform = `translate(${opt.offsetLeft}px, ${opt.offsetTop}px)`;
      if (instant) { void pill.offsetWidth; pill.style.transition = ''; }
    };
    group.classList.add('has-pill');
    group.addEventListener('change', () => move(false));
    const ro = new ResizeObserver(() => move(true));
    ro.observe(group);
    observers.push(ro);
    document.fonts?.ready.then(() => move(true));
    move(true);
  }
  return () => observers.forEach((o) => o.disconnect());
}
