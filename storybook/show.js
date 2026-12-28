import { stories, renderStory } from './generated/registry.js';

const origin = location.origin;
const catalog = new URL('./', location.href);
const modules = Promise.all(
  ['native', 'rich', 'guide', 'model'].map(
    (name) => import(/* @vite-ignore */ catalog.href + name + '.js'),
  ),
);
async function load(lang, route = '') {
  const response = await fetch(catalog.href + lang + '/' + (route || 'home') + '.txt');
  if (!response.ok) throw Error('Missing local page fixture.');
  const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
  doc
    .querySelectorAll(
      'noscript,base,script,link:not([rel=stylesheet]),meta[http-equiv],object,embed',
    )
    .forEach((node) => node.remove());
  for (const href of ['/live.css', '/reader.css']) {
    if (doc.querySelector('link[href="' + href + '"]')) continue;
    const style = doc.createElement('link');
    style.rel = 'stylesheet';
    style.href = href;
    doc.head.append(style);
  }
  return doc;
}
export function show(id, variant, args, globals) {
  const story = stories.find((s) => s.id === id);
  const lang = globals.language || 'en';
  const theme = globals.theme || 'dark';
  const frame = document.createElement('iframe');
  frame.title = story.name[lang === 'pt-BR' ? 1 : 0];
  frame.setAttribute('sandbox', 'allow-same-origin');
  frame.style.cssText =
    'display:block;width:100%;height:100dvh;min-height:320px;border:0;background:' +
    (theme === 'light' ? '#fff' : '#090909');
  frame.dataset.component = id;
  async function paint() {
    const [native, rich, guide, model] = await modules;
    const home = await load(lang);
    const page = native.fromExample(home, {
      ...model.defaults(),
      lang,
      labels: model.labels(lang),
    });
    const loadPage = async (route = '') => {
      const doc = route ? await load(lang, route) : home.cloneNode(true);
      doc.documentElement.dataset.theme = theme;
      native.applyPage(
        doc,
        page,
        [],
        '/' + lang + '/' + (route ? route + '/' : ''),
        false,
        null,
        rich,
        origin,
      );
      return doc;
    };
    const { state, ...values } = args;
    if (!frame.isConnected) return;
    await renderStory(frame, story, {
      page,
      lang,
      theme,
      variant,
      state,
      values,
      origin,
      loadPage,
      native,
      rich,
      rtl: lang === 'ar',
      mountGuide: guide.mountGuide,
    });
    frame.dataset.ready = 'true';
  }
  requestAnimationFrame(() =>
    paint().catch((error) => {
      frame.dataset.error = error.message;
      frame.replaceWith(
        Object.assign(document.createElement('pre'), { textContent: String(error) }),
      );
      console.error(error);
    }),
  );
  return frame;
}
