import { get } from '../ui/dom.ts';
import { choose, input, setValue, slider, toggle, workshop } from './controls.ts';

// Only the protected editor bundle provides a same-origin preview for this frame.
declare const openStudioFrame: undefined | ((frame: HTMLIFrameElement, language: string) => void);

export interface Preview {
  doc: Document;
  jump: (key: string) => void;
  style: HTMLStyleElement;
}

/** Load the same static, localized route as a visitor. Its own viewport runs the real media queries. */
export function viewport(ready: (preview: Preview) => void) {
  const host = get('.ws-screen', workshop);
  const frame = get<HTMLIFrameElement>('iframe', host);
  const grid = workshop.dataset.guide === 'fluid-grid';
  const desktop = grid ? 1200 : 1440;
  const mobile = 390;
  const defaultWidth = () => (host.clientWidth < 510 ? mobile : desktop);
  let width = defaultWidth();
  let language = document.documentElement.lang;
  let preview: Preview | undefined;
  const changeWidth = (value: number) => {
    width = value;
    if (grid) setValue('view', width);
    const scale = Math.min(1, host.clientWidth / width);
    if (!scale) return;
    frame.style.width = width + 'px';
    frame.style.height = Math.ceil(host.clientHeight / scale) + 'px';
    frame.style.transform = 'translateX(-50%) scale(' + scale + ')';
    choose('device', width === mobile ? 'mobile' : width === desktop ? 'desktop' : '');
  };
  new ResizeObserver(() => changeWidth(width)).observe(host);
  toggle('device', (device) => changeWidth(device === 'desktop' ? desktop : mobile));
  if (grid) slider('view', changeWidth);
  frame.addEventListener('load', () => {
    const doc = frame.contentDocument;
    if (!doc || doc.documentElement.lang !== language || !doc.querySelector('.hero')) return;
    const style = doc.createElement('style');
    const chrome = doc.createElement('style');
    chrome.textContent = `html {scrollbar-gutter:auto; scroll-behavior:auto;scrollbar-width:thin}
   .kit-bar, .utilities .locale-button, .utilities .divider {display:none}
   ${grid ? 'header, footer, .skip, main > :not(#blog) {display:none!important} #blog {padding-block:2rem}' : ''}`;
    doc.head.append(chrome, style);
    // A link to a guide should never open another workshop inside this one.
    for (const link of doc.querySelectorAll<HTMLAnchorElement>('a[href]:not([href^="#"])')) {
      if (link.hasAttribute('download')) continue;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    const jump = (key: string) => {
      const target = doc.getElementById(key);
      if (!target) return;
      const top =
        key === 'home'
          ? 0
          : target.getBoundingClientRect().top +
            doc.documentElement.scrollTop -
            (doc.querySelector('header')?.offsetHeight ?? 0);
      doc.defaultView?.scrollTo({ top, behavior: 'instant' });
    };
    preview = { doc, jump, style };
    ready(preview);
    host.setAttribute('aria-busy', 'false');
    frame.style.visibility = 'visible';
  });
  function open(id: string) {
    // Only the build-time language list is allowed to supply a path segment.
    const valid = Array.from(
      document.querySelectorAll<HTMLAnchorElement>('#languages a'),
      (a) => a.lang,
    );
    if (!valid.includes(id)) return;
    language = id;
    host.setAttribute('aria-busy', 'true');
    frame.style.visibility = 'hidden';
    preview = undefined;
    if (typeof openStudioFrame === 'function') return openStudioFrame(frame, language);
    const target = new URL(
      (document.documentElement.dataset.root || '/') + language + '/',
      location.origin,
    );
    frame.contentWindow!.location.replace(target.href);
  }
  changeWidth(width);
  open(language);
  return {
    open,
    reset() {
      changeWidth(defaultWidth());
      if (!preview || language !== document.documentElement.lang)
        open(document.documentElement.lang);
      else {
        preview.jump('home');
        ready(preview);
      }
    },
  };
}

export function mountGrid() {
  let current: Preview | undefined;
  const columns = get<HTMLSelectElement>('#ws-columns');
  const gap = get<HTMLSelectElement>('#ws-gap');
  const heading = input('heading');
  const code = get('.ws-snippet code');
  function change() {
    if (!current) return;
    const list = get('#blog .story-list', current.doc);
    list.style.gridTemplateColumns =
      columns.value === 'auto' ? '' : 'repeat(' + columns.value + ', minmax(0, 1fr))';
    list.style.gap = gap.value === 'auto' ? '' : gap.value + 'px';
    get('.story h3', list).textContent = heading.value || heading.defaultValue;
    const computed = current.doc.defaultView!.getComputedStyle(list);
    const tracks = computed.gridTemplateColumns.split(' ').length;
    code.textContent = `.story-list {
  display: grid;
  grid-template-columns:
    repeat(${tracks}, minmax(0, 1fr));
  gap: ${computed.gap};
}`;
  }
  const observer = new ResizeObserver(change);
  const view = viewport((preview) => {
    current = preview;
    observer.observe(get('#blog .story-list', preview.doc));
    preview.doc.defaultView?.addEventListener('resize', change);
    change();
  });
  // Read the media query result immediately, even in browsers that throttle offscreen frames.
  for (const field of [heading, columns, gap, input('view')])
    field.addEventListener('input', change);
  for (const control of workshop.querySelectorAll('[data-device]'))
    control.addEventListener('click', change);
  return () => {
    columns.value = gap.value = 'auto';
    heading.value = heading.defaultValue;
    view.reset();
  };
}
