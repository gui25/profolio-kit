import { get } from './dom.ts';
export function mountFilter(doc: Document) {
  const controls = get('.list-filter', doc);
  const query = get<HTMLInputElement>('#list-query', doc);
  const filter = doc.querySelector<HTMLSelectElement>('#list-tag');
  const count = get<HTMLOutputElement>('output', controls);
  const empty = get('.list-empty', doc);
  const language = doc.documentElement.lang;
  const number = new Intl.NumberFormat(language);
  const normalize = (s: string) =>
    s
      .toLocaleLowerCase(language)
      .normalize('NFD')
      .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
      .normalize('NFC');
  const items = Array.from(doc.querySelectorAll<HTMLElement>('#results > [data-tags]'), (node) => {
    const tags: string[] = JSON.parse(node.dataset.tags!);
    return { node, tags, words: normalize([node.textContent, ...tags].join(' ')) };
  });
  function sync() {
    const terms = normalize(query.value).trim().split(/\s+/);
    let shown = 0;
    for (const { node, tags, words } of items) {
      node.hidden =
        Boolean(filter?.value && !tags.includes(filter.value)) ||
        !terms.every((term) => words.includes(term));
      if (!node.hidden) shown++;
    }
    empty.hidden = shown !== 0;
    count.value = number.format(shown) + ' / ' + number.format(items.length);
  }
  query.addEventListener('input', sync);
  filter?.addEventListener('change', sync);
  get('button', empty).addEventListener('click', () => {
    query.value = '';
    if (filter) filter.value = '';
    sync();
    query.focus();
  });

  controls.hidden = false;
  sync();

  return sync;
}
