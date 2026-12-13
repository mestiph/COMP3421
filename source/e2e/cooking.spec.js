const { test, expect, capture, member, submitLogin } = require('./fixtures');

async function startUnsaved(page) {
  await member(page);
  expect((await page.request.delete('/api/favorites/1')).ok()).toBeTruthy();
  expect((await page.request.post('/api/auth/logout')).ok()).toBeTruthy();
}

for (const origin of ['/?q=Tomato', '/recipes/1']) {
  test('V06 · Save through sign-in from ' + origin, async ({ page }) => {
    await startUnsaved(page);
    await page.goto(origin);
    const button = page.locator(origin === '/recipes/1' ? '[data-fav]' : '[data-favorite="1"]');
    await button.click();
    await submitLogin(page, 'IncorrectPassword');
    await expect(page.locator('.form-alert')).toBeVisible();
    await submitLogin(page);
    await expect(button).toHaveAttribute('aria-pressed','true');
    expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe(origin);
    await capture(page,'Returned and saved');
    await page.goto('/?view=favorites');
    await expect(page.locator('[data-grid] [data-recipe-id="1"]')).toHaveCount(1);
    await capture(page,'In favorites');
  });
}

test('V07 · Cancel a save and retry a failed save', async ({ page }) => {
  await page.goto('/recipes/2');
  await page.locator('[data-fav]').click();
  await page.getByText('Cancel and return to recipes').click();
  await expect(page.locator('[data-fav]')).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('dishmark.pending-save'))).toBeNull();
  await page.locator('[data-fav]').click();
  await page.route('**/api/favorites/2', route => route.abort(), { times: 1 });
  await submitLogin(page);
  const retry = page.getByRole('button',{ name: 'Retry save' });
  await expect(retry).toBeVisible();
  await capture(page,'Save failed');
  await retry.click();
  await expect(page.locator('[data-fav]')).toHaveAttribute('aria-pressed','true');
  await capture(page,'Save recovered');
});

for (const width of [1280,390]) {
  test('V08 · Discover, save and resume cooking at ' + width + 'px', async ({ page }) => {
    await startUnsaved(page);
    await page.setViewportSize({width, height: 844});
    await page.goto('/');
    const ribbon = page.locator('[data-grid] [data-favorite="1"]');
    await ribbon.click();
    await submitLogin(page);
    await expect(ribbon).toHaveAttribute('aria-pressed','true');
    await page.locator('[name=view][value=favorites]').check();
    await page.locator('[data-grid] a[href="/recipes/1"]').click();
    await page.locator('#ing-0').check();
    await page.locator('.step').first().click();
    await page.reload();
    await expect(page.locator('#ing-0')).toBeChecked();
    await page.getByRole('link',{name:'All recipes'}).click();
    const resume = page.getByRole('link',{name:/Continue cooking/});
    await expect(resume).toHaveAttribute('href','/recipes/1');
    await capture(page,'Resume from gallery');
    await resume.click();
    await expect(page.locator('#ing-0')).toBeChecked();
    await expect(page.locator('.step').first()).toHaveAttribute('aria-checked','true');
    await expect(page.locator('[data-step-count]')).toHaveText('1 of 5 steps complete');
    await page.locator('[data-step-count]').scrollIntoViewIfNeeded();
    await capture(page,'Restored checklist');
  });
}

test('V09 · Most recent recipe, account isolation, finish and reset', async ({ page }) => {
  await member(page);
  for (const id of [1,2]) {
    await page.goto('/recipes/' + id);
    await page.locator('.step').first().click();
  }
  await member(page,'alice');
  await page.goto('/');
  const resume = page.getByRole('link',{name:/Continue cooking/});
  await expect(page.locator('.card').first()).toBeVisible();
  await expect(resume).toHaveCount(0);
  await member(page);
  await page.reload();
  await expect(resume).toHaveAttribute('href','/recipes/2');
  await resume.click();
  await page.locator('[data-finish]').click();
  await page.goto('/');
  await expect(resume).toHaveAttribute('href','/recipes/1');
  await resume.click();
  await page.locator('[data-reset]').click();
  await capture(page,'Reset confirmation');
  await page.locator('[data-confirm]').click();
  await expect(page.locator('[data-progress]')).toBeHidden();
  await page.goto('/');
  await expect(page.locator('.card').first()).toBeVisible();
  await expect(resume).toHaveCount(0);
});

test('V10 · Collection membership and favorites are independent', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await member(page);
  await page.goto('/recipes/2');
  await page.locator('[data-fav]').click();
  await expect(page.locator('[data-fav]')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('[data-collect]')).toBeHidden();
  const more = page.locator('.recipe-actions > summary');
  await more.click();
  await expect(page.getByRole('button', { name: 'Print recipe' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(more).toBeFocused();
  await expect(page.locator('[data-collect]')).toBeHidden();
  await more.click();
  await capture(page,'Recipe actions');
  await page.locator('[data-collect]').click();
  await page.locator('#new-collection').fill('Sunday lunch');
  await page.getByRole('button',{name:'Create',exact:true}).click();
  await expect(page.locator('[data-status]')).toContainText('Created Sunday lunch');
  await page.getByRole('button',{name:'Done'}).click();
  await page.goto('/collections');
  await page.getByRole('link',{name:/Sunday lunch/}).click();
  await expect(page.locator('[data-remove="2"]')).toBeVisible();
  await capture(page,'Saved to collection');
  await page.locator('[data-remove="2"]').click();
  await expect(page.locator('[data-remove="2"]')).toHaveCount(0);
  await capture(page,'Removed from collection');
  await page.goto('/?view=favorites');
  await expect(page.locator('[data-favorite="2"]')).toHaveAttribute('aria-pressed','true');
  await capture(page,'Still in favorites');
});
