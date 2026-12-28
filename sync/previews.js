import { validateAudio } from '../designer/state.js';
import { applyAudio } from './native.js';
import { parseTheme } from '../src/site/theme-tools.ts';

export const previewTypes = {
  studio: ['Profile', 'Perfil'],
  themes: ['Theme', 'Tema'],
  i18n: ['Languages', 'Idiomas'],
  'fluid-grid': ['Grid', 'Grade'],
  button: ['Button', 'Botão'],
  motion: ['Motion', 'Animação'],
  'web-audio': ['Web Audio player', 'Player Web Audio'],
};
const fields = {
  studio: ['name', 'role', 'intro', 'company', 'job', 'summary'],
  button: ['cta', 'radius', 'offset', 'pin'],
  'fluid-grid': ['columns', 'gap', 'heading', 'view'],
  motion: ['time'],
  themes: ['token', 'section'],
  i18n: ['language'],
};

// All user data stays in literal MDX attributes. Only bundled controls can be mounted.
export function previewNode(type, title = '', settings = {}) {
  if (!Object.hasOwn(previewTypes, type)) throw Error('Unknown live preview');
  const attributes = Object.entries({
    type,
    ...(title ? { title } : {}),
    ...(Object.keys(settings).length
      ? { settings: encodeURIComponent(JSON.stringify(settings)) }
      : {}),
  }).map(([name, value]) => ({ type: 'mdxJsxAttribute', name, value }));
  return { type: 'mdxJsxFlowElement', name: 'LivePreview', attributes, children: [] };
}
export function readPreview(node) {
  if (node.type !== 'mdxJsxFlowElement' || node.name !== 'LivePreview' || node.children.length)
    return null;
  const values = Object.create(null);
  for (const attr of node.attributes) {
    if (
      attr.type !== 'mdxJsxAttribute' ||
      !['type', 'title', 'settings'].includes(attr.name) ||
      typeof attr.value !== 'string' ||
      attr.name in values
    )
      return null;
    values[attr.name] = attr.value;
  }
  const { type, title = '', settings } = values;
  if (!Object.hasOwn(previewTypes, type) || title.length > 100 || settings?.length > 240000)
    return null;
  try {
    const state = settings ? JSON.parse(decodeURIComponent(settings)) : {};
    if (!state || typeof state !== 'object' || Array.isArray(state)) return null;
    if (type === 'web-audio') return { type, title, state: validateAudio(state) };
    if (state.texts != null && (typeof state.texts !== 'object' || Array.isArray(state.texts)))
      return null;
    if (state.theme) state.theme = parseTheme(state.theme);
    return { type, title, state };
  } catch {
    return null;
  }
}

const templates = new Map();
export function previewTemplates(origin, lang) {
  const url = origin + '/' + lang + '/previews.json';
  if (!templates.has(url))
    templates.set(
      url,
      fetch(url, { credentials: 'omit' })
        .then((r) => {
          if (!r.ok) throw Error('Preview unavailable');
          return r.json();
        })
        .catch((e) => {
          templates.delete(url);
          throw e;
        }),
    );
  return templates.get(url);
}

function initialize(win, config, changed) {
  const { type, state, title } = config;
  const doc = win.document;
  const panel = doc.querySelector('.workshop');
  panel.dataset.embedded = '';
  const get = (key) => doc.getElementById('ws-' + key);
  if (title) {
    const label = panel.querySelector('.ws-bar strong');
    label.replaceChildren(label.querySelector('svg'), title);
    panel.setAttribute('aria-label', title);
  }
  if (type === 'themes') {
    const controls = panel.querySelector('.ws-controls');
    const theme = state.theme || {
      ...JSON.parse(controls.dataset.themeValues),
      initial: doc.documentElement.dataset.theme,
    };
    controls.dataset.themeValues = JSON.stringify(theme);
  }
  const restore = (key, value) => {
    const el = get(key);
    if (!el || value === undefined) return;
    if (el.type === 'checkbox') el.checked = !!value;
    else if (typeof value === 'string') {
      if (el.localName === 'select' && !Array.from(el.options).some((o) => o.value === value))
        return;
      el.value = value.slice(0, el.maxLength > 0 ? el.maxLength : 512);
    } else return;
    el.dispatchEvent(new win.Event('input', { bubbles: true }));
    el.dispatchEvent(new win.Event('change', { bubbles: true }));
  };
  const order = get('sections');
  const selections = ['mode', 'device', 'speed', 'pane'];
  let applying = true;
  function initial() {
    for (const key of selections) {
      if (state[key] === undefined) continue;
      const item = Array.from(panel.querySelectorAll('button[data-' + key + ']')).find(
        (b) => b.dataset[key] === state[key],
      );
      item?.click();
    }
    for (const key of fields[type]) restore(key, state[key]);
    if (order && Array.isArray(state.sections)) {
      const rows = Array.from(order.children);
      for (const record of state.sections) {
        const row = rows.find((r) => r.dataset.section === record?.id);
        if (!row) continue;
        order.append(row);
        row.querySelector('input').checked = !!record.visible;
      }
      order.querySelector('input')?.dispatchEvent(new win.Event('change', { bubbles: true }));
    }
    applying = false;
  }
  function localized() {
    if (type !== 'i18n') return;
    applying = true;
    const locale = state.texts?.[get('language').value];
    restore('title', locale?.title);
    restore('description', locale?.description);
    applying = false;
  }
  if (changed) {
    const record = (event) => {
      if (applying || !panel.isConnected) return;
      const el = event.target;
      const key = el.id?.replace(/^ws-/, '');
      const button = el.closest('button');
      if (event.type === 'click') {
        if (!button) return;
        if (button.id === 'ws-reset') {
          changed({}, null, true);
          return;
        }
        const selected = selections.find((k) => Object.hasOwn(button.dataset, k));
        if (selected) state[selected] = button.dataset[selected];
        else if (!button.matches('[data-move],[data-palette],#ws-revert,[data-time]')) return;
        if (button.hasAttribute('data-device')) delete state.view;
        if (button.hasAttribute('data-time')) state.time = get('time').value;
        if (button.hasAttribute('data-speed')) delete state.time;
      } else if (key === 'file' && el.files?.length && event.type === 'change') return;
      else if (fields[type].includes(key)) {
        state[key] = el.type === 'checkbox' ? el.checked : el.value;
        if (key === 'view') delete state.device;
      } else if (type === 'i18n' && ['title', 'description'].includes(key)) {
        state.texts ??= {};
        state.texts[get('language').value] = {
          title: get('title').value,
          description: get('description').value,
        };
      } else if (!order?.contains(el) && type !== 'themes') return;
      if (order?.contains(el))
        state.sections = Array.from(order.children, (r) => ({
          id: r.dataset.section,
          visible: r.querySelector('input').checked,
        }));
      if (type === 'themes' && panel.dataset.currentTheme)
        state.theme = JSON.parse(panel.dataset.currentTheme);
      changed(state, button ? null : el);
    };
    for (const event of ['input', 'change', 'click']) panel.addEventListener(event, record);
  }
  return { initial, localized };
}

// Keep the surrounding page and its examples on the same theme. The theme
// playground owns the separate palette inside its own sample page.
const followingTheme = new WeakSet();
function followTheme(doc) {
  if (followingTheme.has(doc)) return;
  followingTheme.add(doc);
  const root = doc.documentElement;
  new MutationObserver(() => {
    for (const frame of doc.querySelectorAll('.live-preview > iframe')) {
      const child = frame.contentDocument;
      if (!child) continue;
      child.documentElement.dataset.theme = root.dataset.theme;
      child.documentElement.style.cssText = root.style.cssText;
      if (frame.parentElement.dataset.preview === 'themes') continue;
      const sample = child.querySelector('.ws-screen iframe')?.contentDocument;
      if (sample) sample.documentElement.dataset.theme = root.dataset.theme;
    }
  }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
}

// One script-restricted frame per block keeps IDs and example state independent.
export async function mountPreview(host, config, origin = '', changed) {
  const doc = host.ownerDocument;
  const lang = doc.documentElement.lang;
  const root = origin || location.origin;
  const audio = config.type === 'web-audio';
  const label =
    config.title ||
    (audio ? 'Web Audio' : lang.startsWith('pt') ? 'Prévia ao vivo' : 'Live preview');
  host.classList.add('live-preview');
  host.dataset.preview = config.type;
  host.textContent = label + '…';
  host.setAttribute('aria-busy', 'true');
  const fallback = () => {
    host.removeAttribute('aria-busy');
    host.textContent = lang.startsWith('pt') ? 'Prévia indisponível.' : 'Preview unavailable.';
  };
  try {
    const [panels, { mountGuide }] = await Promise.all([
      previewTemplates(root, lang),
      import('./guide.js'),
    ]);
    if (!host.isConnected) return;
    followTheme(doc);
    const html = panels[config.type];
    if (typeof html !== 'string') return fallback();
    const shell = new DOMParser().parseFromString(html, 'text/html');
    if (audio) {
      // Set the labels before the iframe is visible, including after Undo.
      applyAudio(shell.querySelector('.sample-demo'), {
        ...config.state,
        title: config.title || undefined,
      });
    }
    const head = shell.head;
    const frame = doc.createElement('iframe');
    const attributes = doc.documentElement;
    shell.documentElement.lang = lang;
    shell.documentElement.dir = attributes.dir;
    shell.documentElement.dataset.theme = attributes.dataset.theme || 'dark';
    shell.documentElement.dataset.root = root + '/';
    shell.documentElement.style.cssText = attributes.style.cssText;
    for (const path of ['/style.css', '/workshop.css', '/live.css']) {
      const link = shell.createElement('link');
      link.rel = 'stylesheet';
      link.href = root + path;
      head.append(link);
    }
    const theme = doc.querySelector('head style:not([data-boot])');
    if (theme) head.append(theme.cloneNode(true));
    const style = shell.createElement('style');
    style.textContent =
      'html{scrollbar-gutter:auto;overflow:hidden}body{margin:0}.sample-demo.wrap{width:100%;padding-block:1rem}.workshop{margin:0}.ws-screen{height:clamp(19rem,46vw,27rem)}';
    head.append(style);
    const languages = doc.getElementById('languages');
    if (!audio && languages) shell.body.append(languages.cloneNode(true));
    for (const script of shell.querySelectorAll('script,base,meta[http-equiv],object,embed'))
      script.remove();
    for (const img of shell.querySelectorAll('img[src]'))
      img.src = new URL(img.getAttribute('src'), root).href;
    for (const frame of shell.querySelectorAll('iframe'))
      frame.setAttribute('sandbox', 'allow-same-origin');
    frame.title = label;
    frame.setAttribute('sandbox', 'allow-same-origin');
    frame.onload = () => {
      if (!frame.isConnected) return;
      frame.onload = null;
      try {
        const win = frame.contentWindow;
        const inner = win.document;
        const guide = inner.querySelector(audio ? '.sample-demo' : '.workshop');
        const controls = audio ? null : initialize(win, config, changed);
        const size = () => {
          frame.style.height = Math.ceil(guide.getBoundingClientRect().height) + 'px';
        };
        mountGuide(win, async (target, id) => {
          target.dataset.language = id;
          try {
            if (!/^[a-z]{2}(?:-[A-Z]{2})?$/.test(id)) throw Error();
            const response = await fetch(root + '/' + id + '/', { credentials: 'omit' });
            if (!response.ok) throw Error();
            const page = new DOMParser().parseFromString(await response.text(), 'text/html');
            if (!target.isConnected || target.dataset.language !== id) return;
            for (const n of page.querySelectorAll(
              'script,base,iframe,object,embed,noscript,meta[http-equiv],link:not([rel=stylesheet])',
            ))
              n.remove();
            for (const n of page.querySelectorAll('img[src],link[href]')) {
              const key = n.hasAttribute('src') ? 'src' : 'href';
              n.setAttribute(key, new URL(n.getAttribute(key), root).href);
            }
            page.documentElement.dataset.theme = inner.documentElement.dataset.theme;
            target.onload = controls?.localized;
            target.srcdoc = '<!doctype html>' + page.documentElement.outerHTML;
          } catch {
            target.closest('.ws-screen')?.setAttribute('aria-busy', 'false');
          }
        });
        inner.addEventListener('click', (e) => {
          const a = e.target.closest('a');
          if (a) {
            e.preventDefault();
            return;
          }
          const button = e.target.closest('[data-dialog]');
          if (button) inner.getElementById(button.dataset.dialog)?.showModal();
          const close = e.target.closest('form[method=dialog] button');
          if (close) {
            e.preventDefault();
            close.closest('dialog')?.close();
          }
        });
        controls?.initial();
        host.removeAttribute('aria-busy');
        size();
        new ResizeObserver(size).observe(guide);
      } catch {
        fallback();
      }
    };
    frame.srcdoc = '<!doctype html>' + shell.documentElement.outerHTML;
    host.replaceChildren(frame);
  } catch {
    fallback();
  }
}
