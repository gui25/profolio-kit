import { get } from './dom.ts';

// Studio previews use the same filters without writing to the editor's URL.
export function mountFilter(doc: Document, view?: Window) {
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
    function words() {
      if (view) return normalize([node.textContent, ...tags].join(' '));
      const content = node.cloneNode(true) as HTMLElement;
      content.querySelectorAll('.canvas-row-tools,.card-block,button').forEach((el) => el.remove());
      return normalize([content.textContent, ...tags].join(' '));
    }
    const item = { node, tags, words: words() };
    // An author may edit a title or summary without remounting the list.
    if (!view)
      node.addEventListener('input', () => {
        item.words = words();
      });
    return item;
  });
  if (!items.length) {
    // No documents exist. A search reset cannot change this state.
    controls.hidden = true;
    empty.hidden = false;
    get('button', empty).hidden = true;
    return;
  }
  if (filter) {
    const available = new Set(items.flatMap((item) => item.tags));
    for (const option of Array.from(filter.options))
      if (option.value && !available.has(option.value)) option.remove();
    filter.hidden = !available.size;
  }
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
  function restore() {
    if (view) {
      const params = new URLSearchParams(view.location.search);
      query.value = params.get('q') ?? '';
      const tag = params.get('tag');
      if (filter) filter.value = tag && items.some(({ tags }) => tags.includes(tag)) ? tag : '';
    }
    sync();
  }
  function update() {
    sync();
    if (!view) return;
    const url = new URL(view.location.href);
    if (query.value) url.searchParams.set('q', query.value);
    else url.searchParams.delete('q');
    if (filter?.value) url.searchParams.set('tag', filter.value);
    else url.searchParams.delete('tag');
    try {
      view.history.replaceState(view.history.state, '', url);
    } catch {
      // Browsers can throttle rapid history changes. Filtering still works offline.
    }
  }
  query.addEventListener('input', update);
  filter?.addEventListener('change', update);
  get('button', empty).addEventListener('click', () => {
    query.value = '';
    if (filter) filter.value = '';
    update();
    query.focus();
  });

  controls.hidden = false;
  restore();
  view?.addEventListener('pageshow', restore);
  view?.addEventListener('popstate', restore);
}
