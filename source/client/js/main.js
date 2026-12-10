// Client entry point: restore the session, start the interaction layer,
// register routes, start the router.
import { session } from './state.js';
import { route, startRouter } from './router.js';
import { initHeader } from './components/header.js';
import { initTooltips } from './components/tooltip.js';
import { initCursor } from './effects/cursor.js';
import { initPointerEffects } from './effects/pointer.js';
import { toast } from './dom.js';

// Views are loaded on demand (dynamic import) so the first page stays light.
route('/', () => import('./views/gallery.js'), { title: 'Recipes' });
route('/recipes/new', () => import('./views/recipeForm.js'), { title: 'New recipe', auth: true });
route('/recipes/:id/edit', () => import('./views/recipeForm.js'), { title: 'Edit recipe', auth: true });
route('/recipes/:id', () => import('./views/recipe.js'), { title: 'Recipe' });
route('/collections', () => import('./views/collections.js').then((m) => ({ render: m.renderList })), { title: 'Collections', auth: true });
route('/collections/:id', () => import('./views/collections.js').then((m) => ({ render: m.renderDetail })), { title: 'Collection', auth: true });
route('/account', () => import('./views/account.js'), { title: 'Account', auth: true });
route('/admin', () => import('./views/admin.js'), { title: 'Admin', auth: true });
route('/login', () => import('./views/auth.js').then((m) => ({ render: m.renderLogin })), { title: 'Log in', guestOnly: true });
route('/register', () => import('./views/auth.js').then((m) => ({ render: m.renderRegister })), { title: 'Create account', guestOnly: true });
route('/404', () => import('./views/notFound.js'), { title: 'Not found', notFound: true });

async function boot() {
  try {
    await session.refresh();
  } catch {
    toast('Could not reach the server. Some features may not work.', { type: 'error' });
  }
  initHeader();
  initTooltips();
  initCursor();
  initPointerEffects();
  startRouter();
  document.documentElement.classList.add('is-ready');
}

boot();
