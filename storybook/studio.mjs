// Exercise the template as downloaded, without access to a remote draft or Blob.
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { resolve, sep, extname } from 'node:path';
import assert from 'node:assert/strict';
const root = resolve('dist'),
  origin = 'https://studio.test';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const errors = [];
  const p = await browser.newPage({
    viewport: { width: 360, height: 780 },
    hasTouch: true,
    isMobile: true,
  });
  p.setDefaultTimeout(6000);
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('dialog', (dialog) =>
    dialog.accept(dialog.type() === 'prompt' ? 'Linked example' : undefined),
  );
  await p.context().route('**/*', async (route) => {
    const url = new URL(route.request().url());
    const file = resolve(
      root,
      '.' + url.pathname + (url.pathname.endsWith('/') ? 'index.html' : ''),
    );
    if (url.origin !== origin || !file.startsWith(root + sep)) return route.abort();
    if (url.pathname.startsWith('/api/')) errors.push('Static mode called an API');
    try {
      const body = await readFile(file);
      const type = {
        '.js': 'text/javascript',
        '.css': 'text/css',
        '.html': 'text/html',
        '.svg': 'image/svg+xml',
        '.json': 'application/json',
        '.woff2': 'font/woff2',
      }[extname(file)];
      await route.fulfill({ body, contentType: type });
    } catch {
      await route.fulfill({ status: 404 });
    }
  });
  await p.goto(origin + '/designer/?lang=en#components');
  const f = p.frameLocator('#preview'),
    book = p.locator('#studio-library');
  await book.locator('[data-story=grid-lab]').tap();
  const link = book.locator('.lib-storybook');
  await link.waitFor();
  const [tab] = await Promise.all([p.context().waitForEvent('page'), link.tap()]);
  await tab.waitForLoadState();
  assert.equal(new URL(tab.url()).pathname, '/storybook/');
  assert.equal(new URL(tab.url()).searchParams.get('path'), '/story/profolio-grid-lab--default');
  await tab
    .frameLocator('#storybook-preview-iframe')
    .frameLocator('iframe[data-ready=true]')
    .locator('[data-lab=grid] input')
    .waitFor({ timeout: 15000 });
  await tab.close();
  await book.locator('.lib-tools select').nth(1).selectOption('compare');
  for (const mode of ['dark', 'light'])
    await book
      .frameLocator('[data-theme=' + mode + '] iframe')
      .locator('[data-lab=grid] input')
      .waitFor();
  await book.locator('.lib-footer button').first().tap();
  await book.locator('[data-story^=custom-]').first().tap();
  assert.equal(new URL(await link.getAttribute('href')).searchParams.has('path'), false);
  await book.locator('.lib-link').tap();
  await f.locator('.studio-component').first().waitFor();
  await p.locator('#workspace-library').tap();
  await book.locator('[data-story^=custom-]').first().tap();
  await book.locator('.lib-primary').tap();
  await f.locator('.studio-component').nth(1).waitFor();
  await p.locator('#workspace-library').tap();
  await book.locator('[data-story^=custom-]').first().tap();
  await book.locator('.lib-footer button').first().tap();
  await p.frameLocator('.doc-surface').locator('.doc-title').fill('Edited example');
  await p.keyboard.press('Escape');
  await book.waitFor();
  await p.keyboard.press('Escape');
  await f.locator('.studio-component h2').first().waitFor();
  assert.deepEqual(await f.locator('.studio-component h2').allTextContents(), ['Edited example']);
  const email = f.locator('.canvas-email input');
  const heading = f.locator('#contact-heading');
  const original = await heading.textContent();
  await email.fill('broken@');
  await p.locator('#publish').tap();
  assert.equal(await p.locator('#dialog').isVisible(), false);
  assert.equal(await email.getAttribute('aria-invalid'), 'true');
  assert.ok(await email.evaluate((el) => el === el.ownerDocument.activeElement));
  await email.fill('contact@example.org');
  assert.equal(
    await f.locator('#contact a[href^="mailto:"]').first().getAttribute('href'),
    'mailto:contact@example.org',
  );
  assert.equal(await heading.textContent(), original);
  await p.locator('#workspace-pages').tap();
  await p.locator('.map-item button').filter({ hasText: '/en/blog/' }).first().tap();
  await p.waitForURL((url) => url.hash === '#edit/blog');
  await f.locator('.open-body').first().tap();
  const doc = p.frameLocator('.doc-surface');
  await doc.locator('.doc-insert').tap();
  await doc.getByText('Component library', { exact: true }).first().tap();
  await book.locator('[data-story=motion-lab]').tap();
  await book.locator('.lib-primary').tap();
  await doc.locator('[data-lab=motion]').first().waitFor();
  assert.deepEqual(errors, []);
  console.log(
    'Static Studio verified on touch, including theme comparison, linked and independent copies, editing and article insertion.',
  );
} finally {
  await browser.close();
}
