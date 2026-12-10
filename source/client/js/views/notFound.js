// 404 view, also reused by other views when a record doesn't exist.
// The big "404" lights up with a checker pattern around the pointer.
import { html, render as paint, btnIcon } from '../dom.js';

export function notFoundView(main, message = 'The page you’re looking for doesn’t exist or has moved.') {
  document.title = 'Not found · DishMark';
  paint(main, html`<section class="lost" data-surface="red">
    <div class="wrap lost__inner">
      <div class="lost__code" aria-hidden="true" data-spot><span class="giant">404</span><span class="giant giant--checker">404</span></div>
      <div class="lost__text">
        <p class="label">Error / 404</p>
        <h1 class="page-title display-title" tabindex="-1">Nothing <em>on this page.</em></h1>
        <p>${message}</p>
        <a class="btn btn--cream" href="/">Back to recipes${btnIcon('arrow')}</a>
      </div>
    </div>
  </section>`);
}

export function render({ main }) {
  notFoundView(main);
}
