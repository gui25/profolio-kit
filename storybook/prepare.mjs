// Only local public examples and reader assets enter the static catalog.
import { mkdir, rm, cp, writeFile, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { stories } from '../sync/stories.js';
import { bundleDocuments } from '../sync/bundle.mjs';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const out = fileURLToPath(new URL('./generated', import.meta.url));
const site = out + '/site';
await rm(out, { recursive: true, force: true });
await mkdir(out + '/csf', { recursive: true });
await mkdir(site, { recursive: true });
await cp('sync/stories.js', out + '/registry.js');
for (const name of [
  'style.css',
  'reader.css',
  'listing.css',
  'workshop.css',
  'echo.svg',
  'landscapes.webp',
  'fonts',
  'covers',
  'code',
  'mark.svg',
]) {
  await cp('dist/' + name, site + '/' + name, { recursive: true });
}
for (const name of ['live.css', 'native.js']) await cp('sync/' + name, site + '/' + name);
await bundleDocuments(site);
await cp('designer/state.js', site + '/model.js');
for (const lang of ['en', 'pt-BR', 'ar']) {
  await mkdir(site + '/' + lang);
  await cp('dist/' + lang + '/previews.json', site + '/' + lang + '/previews.json');
  for (const route of ['', 'experience', 'portfolio', 'blog']) {
    // A portfolio may omit an entire collection.
    const dir = 'dist/' + lang + '/';
    const html = await readFile(dir + (route ? route + '/' : '') + 'index.html', 'utf8').catch(
      (error) => {
        if (!route || error.code !== 'ENOENT') throw error;
        return readFile(dir + 'index.html', 'utf8');
      },
    );
    // Not an executable website. Load a scriptless document from a text fixture.
    await writeFile(
      site + '/' + lang + '/' + (route || 'home') + '.txt',
      html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ''),
    );
  }
}
const ids = new Set();
for (const story of stories) {
  const { id, name, category, description, fields = [], variants = [] } = story;
  if (!/^[a-z0-9-]+$/.test(id) || ids.has(id)) throw Error('Invalid story ID: ' + id);
  ids.add(id);
  const title = category[0].toUpperCase() + category.slice(1) + '/' + name[0];
  const args = { state: 'default' };
  const argTypes = {
    state: {
      control: 'select',
      options: ['default', 'hover', 'focus', 'disabled', 'loading', 'empty', 'error'],
    },
  };
  for (const field of fields) {
    args[field.key] = field.value;
    argTypes[field.key] = {
      name: field.label[0],
      control: field.type || 'text',
      description: field.label[1],
    };
  }
  const meta = {
    argTypes,
    args,
    parameters: {
      docs: {
        description: { component: description.join('\n\n') },
        source: { code: story.body || story.selector || id },
      },
    },
  };
  const lines = [
    "import { show } from '../../show.js';",
    'export default {title:' +
      JSON.stringify(title) +
      ', id:' +
      JSON.stringify('profolio-' + id) +
      ',tags:["autodocs"], ...' +
      JSON.stringify(meta) +
      '};',
  ];
  for (const [index, variant] of (variants.length ? variants : [{ name: ['Default'] }]).entries()) {
    const key = index ? 'Variant' + index : 'Default';
    const preset = Object.fromEntries(
      fields.map((f) => [
        f.key,
        String(
          story.lab?.key === f.key
            ? [story.lab.initial, story.lab.min, story.lab.max][index]
            : index === 1
              ? (story.alt?.[f.key] ?? f.value)
              : f.value,
        ),
      ]),
    );
    lines.push(
      'export const ' +
        key +
        ' = { name:' +
        JSON.stringify(variant.name[0]) +
        ', args:' +
        JSON.stringify(preset) +
        ', render: (args, context) => show(' +
        JSON.stringify(id) +
        ', ' +
        index +
        ', args, context.globals) };',
    );
  }
  await writeFile(out + '/csf/' + id + '.stories.js', lines.join('\n'));
}
console.log('Generated stories for ' + ids.size + ' components.');
