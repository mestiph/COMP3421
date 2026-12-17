const { test, expect, capture, member, submitLogin } = require('./fixtures');

test('V29 · Narrow recipe actions and long cooking titles fit the screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await member(page);
  await page.goto('/recipes/3');
  await page.locator('.recipe-actions summary').click();
  const menu = page.locator('.recipe-actions .dropdown__menu');
  await expect(menu).toBeInViewport({ ratio: 1 });
  await expect(menu.locator('[data-collect]')).toBeInViewport({ ratio: 1 });
  await capture(page, 'Owner menu at 320px');

  const title = 'Strawberry'.repeat(10);
  require('../server/db').getDb().prepare('UPDATE recipes SET title = ? WHERE recipe_id = 1').run(title);
  await page.goto('/recipes/1');
  await page.locator('.ingredients label').first().click();
  await expect(page.locator('[data-finish]')).toBeVisible();
  const fits = el => {
    const bounds = el.getBoundingClientRect();
    return bounds.left >= 0 && bounds.right <= innerWidth && el.scrollWidth <= el.clientWidth + 1;
  };
  for (const selector of ['.method', '.ingredients', '.method__end p']) {
    expect(await page.locator(selector).evaluate(fits)).toBe(true);
  }
  await page.goto('/');
  const resume = page.locator('.resume-cooking a');
  await expect(resume).toContainText(title);
  expect(await resume.evaluate(fits)).toBe(true);
  await capture(page, 'Long title on Continue cooking');
});

test.describe('English interface', () => {
  test.use({ locale: 'zh-TW' });
  test('V30 · Dates stay in English under a Traditional Chinese locale', async ({ page }) => {
    const date = /\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}, \d{4}\b/i;
    await member(page, 'admin');
    await page.goto('/recipes/1');
    await expect(page.locator('html')).toHaveAttribute('translate', 'no');
    await expect(page.locator('.byline')).toContainText(date);
    await capture(page, 'English recipe date');
    await page.goto('/account');
    await expect(page.locator('main p.label').first()).toContainText(date);
    await page.goto('/admin');
    await page.getByRole('tab', { name: /Users/ }).click();
    await expect(page.locator('.user-cell small').first()).toContainText(date);
    await capture(page, 'English account dates');
  });
});

test('V31 · Disabled browser storage still allows browsing and cooking', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    for (const key of ['localStorage', 'sessionStorage']) {
      Object.defineProperty(window, key, { get() { throw new DOMException('Blocked', 'SecurityError'); } });
    }
  });
  await page.goto('/');
  await expect(page.locator('.card').first()).toBeVisible({ timeout: 3000 });
  await page.goto('/recipes/1');
  await page.locator('.step').first().click();
  await expect(page.locator('[data-step-count]')).toContainText('1 of');
  await expect(page.getByText(/unable to save cooking progress/i)).toBeVisible();
  await capture(page, 'Checklist with storage disabled');
  await page.locator('[data-fav]').click();
  await expect(page.locator('[name=username]')).toBeVisible();
  await submitLogin(page);
  await expect(page.locator('[data-fav]')).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});

for (const width of [360, 1366]) {
  test('V26 · Responsive views without console errors at ' + width + 'px', async ({ page }) => {
    await page.setViewportSize({ width, height: width === 360 ? 780 : 900 });
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    const checkView = async (path, ready) => {
      await page.goto(path);
      await expect(page.locator(ready).first()).toBeVisible();
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(document.getAnimations()
          .filter(a => a.effect.getTiming().iterations !== Infinity)
          .map(a => a.finished.catch(() => {})));
      });
      expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(width);
      expect(errors, path).toEqual([]);
      await capture(page, width + 'px ' + path);
    };
    await checkView('/login', '#a-username');
    await checkView('/register', '#a-confirm');
    await member(page);
    await checkView('/', '.card');
    await checkView('/recipes/3', '.recipe-title');
    await page.locator('.recipe-actions > summary').click();
    await expect(page.locator('.recipe-actions .dropdown__item')).toHaveText([
      'Add to collection', 'Print recipe', 'Edit recipe', 'Delete recipe',
    ]);
    await capture(page, width + 'px recipe owner actions');
    await checkView('/recipes/new', '#f-title');
    await checkView('/collections', '.collection-tile');
    await checkView('/collections/3', '.card');
    await checkView('/account', '[data-profile]');
    await page.request.post('/api/auth/logout');
    await member(page, 'admin');
    await checkView('/admin', '[data-tag-list] li');
  });
}

for (const width of [1280, 390]) {
  test('V01 · Guests land on the recipe gallery at ' + width + 'px', async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'All recipes' })).toBeVisible();
    await expect(page.getByRole('searchbox')).toBeVisible();
    await expect(page.locator('[data-grid] .card').first()).toBeInViewport();
    expect(await page.evaluate(() => scrollY)).toBe(0);
    await expect(page.getByRole('link', { name: 'New recipe', exact: true })).toHaveCount(0);
    await capture(page, 'Guest gallery first viewport');
    await page.locator('[data-grid] .card__link').first().click();
    await page.getByRole('link', { name: 'All recipes', exact: true }).click();
    await expect(page).toHaveURL('/');
    await expect(page.locator('[data-grid] .card').first()).toBeInViewport();
  });
}

for (const width of [1280, 390]) {
  test('V02 · Member home at ' + width + 'px', async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/login');
    await expect(page.locator('.auth__art .label')).toHaveCSS('font-family', /Space Mono/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCSS('font-family', /Space Mono/);
    await page.evaluate(() => document.fonts.ready);
    await page.locator('.auth__card .page-title').evaluate(heading =>
      Promise.all(heading.getAnimations({ subtree: true }).map(animation => animation.finished)));
    await capture(page, 'Login typography');
    await submitLogin(page);
    await expect(page.getByRole('heading', { level: 1, name: 'All recipes' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'New recipe', exact: true })).toHaveCount(1);
    await page.reload();
    await expect(page.locator('.card').first()).toBeInViewport();
    await expect(page.locator('.card__title').first()).toHaveCSS('font-family', /Space Mono/);
    expect(await page.evaluate(() => scrollY)).toBe(0);
    await capture(page, 'First viewport');
  });
}

test('V20 · Card tilt keeps the save ribbon steady and respects reduced motion', async ({ page }) => {
  await page.goto('/');
  const card = page.locator('.card').first();
  const title = card.locator('.card__title');
  await title.hover({ position: { x: 15, y: 10 } });
  await expect(card).toHaveCSS('transform', /matrix3d/);
  await expect(card.locator('.card__reveal li').first()).toHaveCSS('opacity', '1');
  await expect(page.locator('#main img')).toHaveCount(12);
  await capture(page, 'Tilted recipe with ingredients');
  await card.locator('.ribbon').hover();
  await expect(card).toHaveCSS('transform', 'none');

  await title.hover();
  await expect(card).toHaveCSS('transform', /matrix3d/);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(card).toHaveCSS('transform', 'none');
  await card.hover({ position: { x: 60, y: 60 } });
  await expect(card).toHaveCSS('transform', 'none');
  await capture(page, 'Recipe with reduced motion');

  await member(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/collections');
  const tile = page.locator('.collection-tile').first();
  await tile.hover({ position: { x: 50, y: 40 } });
  await expect(tile).toHaveCSS('transform', /matrix3d/);
  await capture(page, 'Collection tile tilt');
});

test('V21 · Sorting moves cards and removing a favorite closes the gap', async ({ page }) => {
  await member(page);
  await page.goto('/?view=favorites');
  const cards = page.locator('.card');
  await expect(cards).toHaveCount(3);
  // Observe actual animations as they start so slow test runners can see them too.
  await page.locator('[data-grid]').evaluate(grid => {
    window.cardMotion = [];
    new MutationObserver(() => {
      for (const item of grid.children) {
        for (const animation of item.getAnimations()) {
          const start = animation.effect.getKeyframes()[0].transform;
          window.cardMotion.push(start.startsWith('translate') ? 'move' : 'remove');
        }
      }
    }).observe(grid, { childList: true, subtree: true, attributeFilter: ['inert'] });
  });
  await page.getByRole('radio', { name: 'A–Z' }).check();
  await expect.poll(() => page.evaluate(() => window.cardMotion)).toContain('move');
  const removed = await cards.first().getAttribute('data-recipe-id');
  await page.locator('[data-grid]').evaluate(async grid => {
    await Promise.all([...grid.children].flatMap(li => li.getAnimations().map(a => a.finished)));
    window.cardMotion = [];
  });
  await cards.first().locator('.ribbon').click();
  await expect(cards).toHaveCount(2);
  await expect(page.locator('[data-recipe-id="' + removed + '"]')).toHaveCount(0);
  expect(await page.evaluate(() => window.cardMotion)).toEqual(expect.arrayContaining(['remove', 'move']));
  await expect(page.locator('[data-result-line]')).toContainText('2 recipes');
  await page.locator('[data-grid]').evaluate(grid =>
    Promise.all([...grid.children].flatMap(li => li.getAnimations().map(a => a.finished))));
  await capture(page, 'Favorites after removal');
});

test('V27 · The entire cooking time stays clear of the tilting photo', async ({ page }) => {
  await page.goto('/recipes/1');
  const photo = page.locator('.recipe-art__media');
  const time = page.locator('.recipe-art__num');
  await expect(time).toHaveText('15min');
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 390, 768, 896, 1366]) {
    await page.setViewportSize({ width, height: 850 });
    await time.scrollIntoViewIfNeeded();
    await photo.hover({ position: { x: 24, y: 24 } });
    await expect(photo).toHaveCSS('transform', /matrix3d/);
    await photo.evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
    const visible = await time.evaluate(el => {
      const photo = document.querySelector('.recipe-art__media').getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(el);
      return [...range.getClientRects()].every(rect =>
        rect.left > photo.right && rect.right <= innerWidth &&
        el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)));
    });
    expect(visible, 'Cooking time at ' + width + 'px').toBe(true);
    await capture(page, '15 minutes at ' + width + 'px', { animations: 'disabled' });
    await page.mouse.move(5, 5);
    await expect(photo).toHaveCSS('transform', 'none');
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await photo.hover({ position: { x: 25, y: 25 } });
  await expect(photo).toHaveCSS('transform', 'none');
});

test('V28 · Back restores focus without leaving a second ingredient overlay', async ({ page }) => {
  await page.goto('/');
  const first = page.locator('.card').first();
  const second = page.locator('.card').nth(1);
  const ingredients = card => card.locator('.card__reveal li').first();
  for (const back of ['browser', 'All recipes']) {
    await second.locator('.card__link').click();
    await expect(page.locator('.recipe-title')).toBeVisible();
    await page.mouse.move(5, 5);
    if (back === 'browser') await page.goBack();
    else await page.getByRole('link', { name: 'All recipes', exact: true }).click();
    await expect(second.locator('.card__link')).toBeFocused();
    await expect(ingredients(second)).toHaveCSS('opacity', '0');
    await capture(page, back + ' with pointer away from the grid');
    await first.hover();
    await expect(ingredients(first)).toHaveCSS('opacity', '1');
    await expect(ingredients(second)).toHaveCSS('opacity', '0');
    await capture(page, back + ' with only the first card hovered');
  }
});

test('V17 · Login opens without a screen-wide animation', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await expect(page.locator('.card').first()).toBeVisible();
  const arrival = await page.locator('#site-nav').getByRole('link', { name: 'Log in' }).evaluate(link => {
    return new Promise(resolve => {
      const observer = new MutationObserver(() => {
        const view = document.querySelector('#main > .view');
        if (location.pathname !== '/login' || !view?.querySelector('#a-username')) return;
        observer.disconnect();
        resolve({
          opacity: getComputedStyle(view).opacity,
          overlay: getComputedStyle(view, '::after').content,
          animations: view.getAnimations({ subtree: true }).length,
        });
      });
      observer.observe(document.querySelector('#main'), { childList: true, subtree: true });
      link.click();
    });
  });
  expect(arrival).toEqual({ opacity: '1', overlay: 'none', animations: 0 });
  await expect(page.getByLabel('Username')).toBeVisible();
  await capture(page, 'Login form after a direct swap');
});

test('V03 · Back restores filtered results and position', async ({ page, context }) => {
  await member(page);
  await page.goto('/');
  await page.locator('#search-input').fill('tomato');
  await expect(page).toHaveURL(/q=tomato/);
  await page.locator('[data-tags] [data-tag="1"]').click();
  await page.locator('[name=sort][value=quickest]').check();
  const card = page.locator('[data-grid] a[href="/recipes/1"]');
  await expect(page.locator('[data-grid]')).toHaveAttribute('aria-busy','false');
  await card.scrollIntoViewIfNeeded();
  const before = await card.boundingBox();
  const profiler = await context.newCDPSession(page);
  const events = [];
  profiler.on('Tracing.dataCollected', batch => events.push(...batch.value));
  await profiler.send('Tracing.start', { categories: 'devtools.timeline,blink.user_timing', transferMode: 'ReportEvents' });
  await card.click();
  await expect(page.locator('.recipe-title')).toBeVisible();
  await page.evaluate(() => Promise.all(document.getAnimations().filter(a => a.effect?.getTiming().iterations !== Infinity).map(a => a.finished.catch(() => {}))));
  const finished = new Promise(resolve => profiler.once('Tracing.tracingComplete', resolve));
  await profiler.send('Tracing.end');
  await finished;
  await profiler.detach();
  await test.info().attach('Transition profile.json', { body: JSON.stringify({ traceEvents: events }), contentType: 'application/json' });
  await page.goBack();
  await expect(page.locator('#search-input')).toHaveValue('tomato');
  await expect(page.locator('[name=sort][value=quickest]')).toBeChecked();
  await expect(page.locator('[data-tags] [data-tag="1"]')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => Math.abs((await card.boundingBox()).y - before.y)).toBeLessThan(10);
  await capture(page, 'Restored results');
});

test('V15 · Sort indicator stays inside its track while sliding', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const sort = page.getByRole('group', { name: 'Sort recipes by' });
  await expect(page.locator('.card').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);

  for (const name of ['Newest', 'Featured']) {
    await sort.getByRole('radio', { name }).check();
    const samples = await sort.evaluate((group) => {
      const pill = group.querySelector('.seg__pill');
      const track = group.getBoundingClientRect();
      const animations = pill.getAnimations();
      animations.forEach(animation => animation.pause());
      const outside = [];
      for (let time = 0; time <= 500; time += 20) {
        animations.forEach(animation => { animation.currentTime = time; });
        const { left, right } = pill.getBoundingClientRect();
        if (left < track.left - 1 || right > track.right + 1) outside.push(time);
      }
      animations.forEach(animation => { animation.currentTime = 180; });
      return { outside, moving: animations.length > 0 };
    });
    expect(samples.moving).toBe(true);
    expect(samples.outside).toEqual([]);
    await capture(page, 'Indicator sliding toward ' + name, { animations: 'allow' });
    await sort.locator('.seg__pill').evaluate(pill => {
      pill.getAnimations().forEach(animation => animation.finish());
    });
  }
});

test('V16 · Login, recipe and collection buttons have distinct hover treatments', async ({ page }) => {
  await page.goto('/login');
  const loginLink = page.locator('#site-nav').getByRole('link', { name: 'Log in', exact: true });
  await loginLink.hover();
  await expect(loginLink).toHaveCSS('text-decoration-line', 'underline');
  const login = page.getByRole('button', { name: 'Log in', exact: true });
  const loginGlyph = login.locator('.btn__glyph');
  await expect(loginGlyph).toHaveCount(1);
  await expect(loginGlyph).toHaveCSS('transform', 'none');
  await login.hover();
  await expect(loginGlyph).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 5, 0)');
  await capture(page, 'Log in arrow nudged forward');

  await page.goto('/register');
  const register = page.getByRole('button', { name: 'Create account', exact: true });
  const registerArrow = register.locator('.btn__icon--arrowUpRight .btn__glyph--next');
  await expect(registerArrow).toHaveCount(1);
  await register.hover();
  await expect(registerArrow).toHaveCSS('transform', 'none');

  await member(page);
  await page.goto('/');
  const newRecipe = page.getByRole('link', { name: 'New recipe', exact: true });
  await newRecipe.hover();
  await expect(newRecipe.locator('.btn__glyph')).toHaveCSS('transform', 'matrix(1.35, 0, 0, 1.35, 0, 0)');
  await capture(page, 'New recipe hover in the gallery');
  await newRecipe.click();

  const addRecipe = page.getByRole('button', { name: 'Add recipe', exact: true });
  const addGlyph = addRecipe.locator('.btn__glyph');
  await expect(addGlyph).toHaveCount(1);
  await addRecipe.hover();
  await expect(addGlyph).toHaveCSS('transform', 'matrix(1.35, 0, 0, 1.35, 0, 0)');
  await capture(page, 'Add recipe plus expanded in place');

  await page.goto('/collections');
  const newCollection = page.getByRole('button', { name: 'New collection', exact: true });
  const folder = newCollection.locator('.btn__glyph');
  await newCollection.hover();
  await expect(folder).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, -4)');
  await capture(page, 'New collection folder lifted');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(folder).toHaveCSS('transform', 'none');
});

test.describe('Touch controls', () => {
  test.use({ hasTouch: true });
  for (const width of [320, 360, 390]) {
    test('V04 · Mobile filters at ' + width + 'px', async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await member(page);
      await page.goto('/');
      const tags = page.locator('.tag-filter__trigger');
      const sort = page.locator('.sort-trigger');
      await expect(tags).toHaveText('All tags');
      await expect(sort).toHaveText('Featured');
      await tags.tap();
      await page.locator('[data-mobile-tags] [data-tag="5"]').tap();
      await expect(tags).toHaveText('Breakfast');
      await expect(page.locator('.card')).toHaveCount(2);
      await page.locator('.card__media img').evaluateAll(images => Promise.all(images.map(img => img.decode())));
      await capture(page, 'Breakfast selected', { animations: 'disabled' });
      await sort.tap();
      const featured = page.locator('[data-mobile-sort="featured"]');
      await expect(featured).toHaveCSS('font-family', /Space Mono/);
      await expect(featured).toHaveAttribute('aria-pressed', 'true');
      await capture(page, 'Mobile sort choices', { animations: 'disabled' });
      await page.locator('[data-mobile-sort="quickest"]').tap();
      await expect(page).toHaveURL(/sort=quickest/);
      await expect(page.locator('.card__link').first()).toHaveText('Overnight Oats with Berries');
      await expect(sort).toHaveText('Quickest');
      await tags.tap();
      const tag = page.locator('[data-mobile-tags] [data-tag="8"]');
      await expect(tag).toContainText('Gluten-Free');
      expect(await tag.evaluate(el => el.scrollWidth <= el.clientWidth)).toBeTruthy();
      await capture(page, 'Open tag list', { animations: 'disabled' });
      await tag.tap();
      await expect(tags).toHaveText('Gluten-Free');
      await expect(sort).toHaveText('Quickest');
      await expect(page.locator('.card__tags').first()).toContainText('Gluten-Free');
      await page.locator('.card__media img').first().evaluate(img => img.decode());
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
      await capture(page, 'Selected tag', { animations: 'disabled' });
      await page.reload();
      await expect(tags).toHaveText('Gluten-Free');
      await expect(sort).toHaveText('Quickest');
      await tags.tap();
      await page.locator('[data-mobile-tags] [data-tag=""]').tap();
      await expect(tags).toHaveText('All tags');
      await expect(sort).toHaveText('Quickest');
      await page.setViewportSize({ width: 1280, height: 844 });
      await expect(page.locator('[name=sort][value=quickest]')).toBeChecked();
    });
  }
});

test('V05 · Scrollbar highlights on consecutive drags', async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 800 });
  await member(page);
  await page.goto('/');
  const bar = page.locator('[data-tag-scrollbar]');
  await expect(bar).toBeVisible();
  const { x,y,width,height } = await bar.boundingBox();
  for (const pass of [1,2]) {
    const start = pass === 1 ? 10 : width - 10;
    await page.mouse.move(x + start, y + height/2);
    await page.mouse.down();
    const from = await bar.inputValue();
    await page.mouse.move(x + (pass === 1 ? width - 10 : 10), y + height/2);
    await expect(bar).not.toHaveValue(from);
    await expect(bar).toHaveCSS('outline-style', 'solid');
    await expect(bar).toHaveCSS('cursor', 'grabbing');
    await capture(page, 'Drag ' + pass + ' held');
    await page.mouse.move(x + 40, y + 35);
    await page.mouse.up();
    await expect(bar).not.toHaveClass(/is-dragging/);
    await page.locator('#results-title').click();
  }
});

test('V11 · Keyboard filtering and reduced-motion cooking', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await member(page);
  await page.goto('/');
  async function tabTo(selector) {
    for (let i = 0; i < 80; i++) {
      await page.keyboard.press('Tab');
      if (await page.evaluate(s => document.activeElement.matches(s), selector)) return;
    }
    throw Error('Tab order did not reach ' + selector);
  }
  await tabTo('.tag-filter__trigger');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Escape');
  await expect(page.locator('.tag-filter__trigger')).toBeFocused();
  await expect(page.locator('.tag-filter__trigger')).toHaveCSS('outline-style','solid');
  await page.keyboard.press('Enter');
  await tabTo('[data-mobile-tags] [data-tag="5"]');
  await page.keyboard.press('Enter');
  await expect(page.locator('.tag-filter__trigger')).toHaveText('Breakfast');
  await tabTo('.card__link');
  await page.keyboard.press('Enter');
  await tabTo('#ing-0');
  await page.keyboard.press('Space');
  await expect(page.locator('#ing-0')).toBeChecked();
  await tabTo('.step');
  await page.keyboard.press('Space');
  await expect(page.locator('.step').first()).toHaveAttribute('aria-checked','true');
  await capture(page,'Keyboard checklist');
});

test('V12 · Empty search and failed load recover', async ({ page }) => {
  await member(page);
  await page.goto('/');
  await page.locator('#search-input').fill('zzunlikelyrecipe');
  await expect(page.locator('[data-clear]')).toBeVisible();
  await capture(page,'Empty results');
  await page.locator('[data-clear]').click();
  await expect(page.locator('.card').first()).toBeVisible();
  await page.route('**/api/recipes?*', route => route.abort(), { times: 1 });
  await page.locator('[name=sort][value=quickest]').check();
  await expect(page.locator('[data-retry]')).toBeVisible();
  await capture(page,'Load failed');
  await page.locator('[data-retry]').click();
  await expect(page.locator('.card').first()).toBeVisible();
  await capture(page,'Recovered results');
});

test('V13 · Search submits once and cancels stale work', async ({ page }) => {
  const recipeRequests = [];
  page.on('request', request => {
    if (new URL(request.url()).pathname === '/api/recipes') recipeRequests.push(new URL(request.url()));
  });
  await page.goto('/');
  await expect(page.locator('.card').first()).toBeVisible();
  const search = page.getByRole('searchbox');
  const submit = (value) => search.evaluate((input, query) => {
    input.value = query;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.form.requestSubmit();
  }, value);
  await submit('tomato');
  await expect(page.locator('[data-result-line]')).toContainText('tomato');
  // Allow the original debounce interval to elapse before counting requests.
  await search.evaluate(() => new Promise(resolve => setTimeout(resolve, 300)));
  expect(recipeRequests.filter(url => url.searchParams.get('q') === 'tomato')).toHaveLength(1);

  let releaseSlowRequest;
  const slowRequest = new Promise(resolve => { releaseSlowRequest = resolve; });
  await page.route('**/api/recipes?**q=unlikely-slow-result**', async route => {
    await slowRequest;
    await route.abort().catch(() => {});
  });
  try {
    const started = page.waitForRequest(request => request.url().includes('q=unlikely-slow-result'));
    await submit('unlikely-slow-result');
    const superseded = await started;
    const cancelled = page.waitForEvent('requestfailed', { predicate: request => request === superseded });
    await search.evaluate(input => {
      input.value = 'tomato';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('[data-tags] [data-tag="1"]').click();
    });
    await cancelled;
    await expect(page.locator('[data-result-line]')).toContainText('tagged Quick Meal');
    await expect(page.locator('.card__link').first()).toContainText('Tomato');
    await capture(page, 'Latest search with tag filter');
  } finally {
    releaseSlowRequest();
  }

  await search.evaluate(input => {
    input.value = 'discard-on-navigation';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('.card__link').click();
  });
  await expect(page.locator('.recipe-title')).toBeVisible();
  await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 300)));
  await expect(page).toHaveURL(/\/recipes\/1$/);
  expect(recipeRequests.some(url => url.searchParams.get('q') === 'discard-on-navigation')).toBe(false);
});

test('V14 · Pagination retry preserves results and Back restores the loaded page', async ({ page }) => {
  const { getDb } = require('../server/db');
  const db = getDb();
  const add = db.prepare('INSERT INTO recipes (author_id, title, cook_time_mins, servings) VALUES (2, ?, 25, 2)');
  const details = db.prepare('INSERT INTO recipe_details (recipe_id, ingredients_text, instructions_text) VALUES (?, ?, ?)');
  for (let index = 1; index <= 4; index++) {
    const { lastInsertRowid } = add.run('Pagination recipe ' + index);
    details.run(lastInsertRowid, '1 onion', 'Slice and cook.');
  }
  await page.goto('/');
  const cards = page.locator('[data-grid] .card');
  await expect(cards).toHaveCount(12);
  const firstBatch = await cards.evaluateAll(items => items.map(item => item.dataset.recipeId));
  await page.route('**/api/recipes?**page=2**', route => route.abort(), { times: 1 });
  await page.getByRole('button', { name: 'Show more recipes' }).click();
  const retry = page.getByRole('button', { name: 'Retry', exact: true });
  await expect(retry).toBeVisible();
  expect(await cards.evaluateAll(items => items.map(item => item.dataset.recipeId))).toEqual(firstBatch);
  await capture(page, 'Existing recipes with pagination retry');
  const retryRequest = page.waitForRequest(request => new URL(request.url()).searchParams.get('page') === '2');
  await retry.click();
  await retryRequest;
  await expect(cards).toHaveCount(16);
  expect(new Set(await cards.evaluateAll(items => items.map(item => item.dataset.recipeId))).size).toBe(16);

  const lastCard = cards.last().locator('.card__link');
  await lastCard.scrollIntoViewIfNeeded();
  const target = await lastCard.getAttribute('href');
  const before = (await lastCard.boundingBox()).y;
  await lastCard.click();
  await page.goBack();
  await expect(cards).toHaveCount(16);
  await expect(lastCard).toHaveAttribute('href', target);
  await expect.poll(async () => Math.abs((await lastCard.boundingBox()).y - before)).toBeLessThan(10);
  await capture(page, 'Restored gallery after retry');
});
