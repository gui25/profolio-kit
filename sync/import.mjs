// Convert local portfolio content to a private Studio backup. Never upload during conversion.
import { createProcessor } from '@mdx-js/mdx';
import { writeFile } from 'node:fs/promises';
import { loadSite } from '../src/site/storage.ts';
import { readEntries, selectEntries } from '../src/publishing/content.ts';
import { defaults, languages, labels, normalize } from '../designer/state.js';
import { pathToFileURL } from 'node:url';

function prose(node) {
  if (['text', 'inlineCode', 'code'].includes(node.type)) return node.value;
  if (node.type === 'break') return '\n';
  if (node.type === 'image') return node.alt || '';
  // Never evaluate imported expressions, code, or components.
  const text = (node.children ?? [])
    .map(prose)
    .filter(Boolean)
    .join(node.type === 'root' ? '\n\n' : node.type === 'list' ? '\n' : '');
  return node.type === 'link' && /^https:\/\//.test(node.url) ? text + ' (' + node.url + ')' : text;
}
export async function convert(lang = 'en') {
  if (!Object.hasOwn(languages, lang)) throw Error('Choose a supported primary language.');
  const { site } = await loadSite();
  const entries = await readEntries();
  const hidden = new Set(site.hidden);
  const translations = {};
  for (const id of Object.keys(languages)) {
    const copy = site.texts[id];
    const projects = hidden.has('portfolio')
      ? []
      : selectEntries(entries, id, 'portfolio').map((p) => ({
          title: p.title,
          description: p.description,
          url: p.url || p.repository || '',
          image: '',
        }));
    translations[id] = {
      ...defaults(),
      name: site.name,
      lang: id,
      role: copy.role,
      bio: copy.intro,
      email: hidden.has('contact') ? '' : site.email,
      labels: labels(id),
      projects,
      skills: hidden.has('stack') ? [] : site.stack.map((item) => item.label),
    };
  }
  const primary = translations[lang];
  delete translations[lang];
  const posts = [];
  const processor = createProcessor();
  if (!hidden.has('blog'))
    for (const entry of entries) {
      if (entry.kind !== 'blog' || entry.status === 'draft') continue;
      if (
        entry.status === 'sample' &&
        entries.some((other) => other.kind === 'blog' && other.status === 'published')
      )
        continue;
      const { locale, slug, title, date, body } = entry;
      posts.push({
        lang: locale,
        slug,
        title,
        date,
        body: prose(processor.parse(body)),
        draft: false,
      });
    }
  const data = normalize({ ...primary, translations, posts });
  if (Buffer.byteLength(JSON.stringify(data)) > 3950000)
    throw Error('Reduce the imported content to fit 4 MB.');
  return data;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const data = await convert(process.argv[2]);
  await writeFile('profolio-backup.json', JSON.stringify(data), { flag: 'wx', mode: 0o600 });
  console.log(
    'Created profolio-backup.json with ' +
      (1 + Object.keys(data.translations).length) +
      ' languages and ' +
      data.posts.length +
      ' posts. Review before publishing.',
  );
}
