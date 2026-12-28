import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, resolve, sep } from 'node:path';
import { once } from 'node:events';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { stories } from '../sync/stories.js';

const root = resolve('storybook-static');
const types = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
};
const server = createServer(async (req, res) => {
  try {
    const path = resolve(root, '.' + new URL(req.url, 'http://localhost').pathname);
    if (!path.startsWith(root + sep)) throw Error();
    const file = await readFile(path);
    res.writeHead(200, { 'content-type': types[extname(path)] || 'text/plain' }).end(file);
  } catch {
    res.writeHead(404).end();
  }
});
const entries = JSON.parse(await readFile(root + '/index.json', 'utf8')).entries;
for (const { id, variants } of stories) {
  assert.ok(entries['profolio-' + id + '--docs'], id + ' docs missing');
  for (let i = 0; i < (variants?.length || 1); i++)
    assert.ok(
      entries['profolio-' + id + '--' + (i ? 'variant-' + i : 'default')],
      id + ' story missing',
    );
}
const axe = await readFile(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  const page = await browser.newPage({
    viewport: { width: 390, height: 660 },
    reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on('pageerror', (error) => {
    errors.push(error.message);
    console.log('Page error:', error.message);
  });
  await page.route('**/*', (route) =>
    route
      .request()
      .url()
      .startsWith(origin + '/')
      ? route.continue()
      : route.abort(),
  );
  async function visit(id, globals = 'theme:dark;language:en', args = '') {
    await page.goto(
      origin +
        '/iframe.html?viewMode=story&id=profolio-' +
        id +
        '--default&globals=' +
        globals +
        '&args=' +
        args,
    );
    const frame = page.locator('iframe[data-ready=true]');
    await frame.waitFor().catch(async (e) => {
      console.log((await page.locator('body').innerText()).slice(0, 600));
      throw e;
    });
    const doc = await frame.elementHandle().then((n) => n.contentFrame());
    await doc.evaluate(() => document.fonts.ready.then(() => true));
    return doc;
  }
  const grid = await visit('grid-lab');
  const slider = grid.locator('[data-lab=grid] input');
  const output = grid.locator('[data-lab=grid] output');
  await slider.press('ArrowRight');
  assert.equal(await output.innerText(), '5');
  await slider.press('ArrowLeft');
  assert.equal(await output.innerText(), '4');
  // The production specimen sandbox disallows the scripts and animation timers
  // that axe requires. Audit its scriptless DOM in a separate, isolated test tab.
  const audit = await browser.newPage({ viewport: { width: 390, height: 660 } });
  await audit.route('**/*', (route) =>
    route
      .request()
      .url()
      .startsWith(origin + '/')
      ? route.continue()
      : route.abort(),
  );
  await audit.goto(origin + '/en/home.txt');
  await audit.setContent(await grid.content());
  await audit.addScriptTag({ content: axe });
  const failures = await audit.evaluate(async () =>
    (
      await window.axe.run(document.querySelector('main'), {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] },
      })
    ).violations.map((v) => v.id),
  );
  await audit.close();
  assert.deepEqual(failures, []);
  await mkdir('test-results', { recursive: true });
  const screenshot = await grid
    .locator('.lab-canvas')
    .screenshot({ path: 'test-results/grid.png', animations: 'disabled' });
  const pixels = await sharp(screenshot)
    .resize(32, 16, { fit: 'fill' })
    .greyscale()
    .raw()
    .toBuffer();
  if (process.env.UPDATE_STORIES === '1')
    await writeFile('grid.reference.txt', pixels.toString('base64') + '\n');
  const reference = Buffer.from(await readFile('grid.reference.txt', 'utf8'), 'base64');
  assert.equal(reference.length, pixels.length);
  const difference =
    reference.reduce((total, p, i) => total + Math.abs(p - pixels[i]), 0) / pixels.length;
  assert.ok(
    difference <= 3,
    'Grid screenshot changed. Inspect test-results/grid.png before updating the baseline.',
  );
  const rtl = await visit('button', 'theme:light;language:ar');
  assert.equal(await rtl.locator('html').getAttribute('dir'), 'rtl');
  assert.equal(await rtl.locator('html').getAttribute('data-theme'), 'light');
  await rtl.locator('.primary').waitFor();
  const disabled = await visit('button-lab', 'theme:dark;language:pt-BR', 'state:disabled');
  assert.ok(await disabled.locator('[data-lab] input').isDisabled());
  assert.deepEqual(errors, []);
  console.log(
    'Checked registry, keyboard interaction, axe, visual baseline, RTL, light/dark and disabled controls.',
  );
} finally {
  await browser.close();
  server.close();
}
