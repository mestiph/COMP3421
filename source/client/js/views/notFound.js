// 404 view, also reused by other views when a record doesn't exist.
import { html, render as paint, btnIcon } from '../dom.js';

export function notFoundView(main, message = 'The page you’re looking for doesn’t exist or has moved.') {
  document.title = 'Not found · DishMark';
  paint(main, html`<section class="lost" data-surface="red">
    <div class="wrap lost__inner">
      <div class="lost__text">
        <p class="label">Error / 404</p>
        <h1 class="page-title section-title" tabindex="-1">Page not found</h1>
        <p>${message}</p>
        <a class="btn btn--cream" href="/">Back to recipes${btnIcon('arrow')}</a>
      </div>
    </div>
  </section>`);
}

export function render({ main }) {
  notFoundView(main);
}
