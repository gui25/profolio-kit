import { availableCollections, listingPath } from '../../../src/publishing/listing.ts';
import { mountFilter } from '../../../src/ui/filter.ts';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { renderBody } from '../../../src/layout.ts';
import { resolveLocale } from '../../../src/site/content.ts';
import { themeCss } from '../../../src/site/theme.ts';
import type { Site } from '../../../src/site/schema.ts';
import type { Shelf } from '../../../src/publishing/view.ts';
import { Modes, Tool, useStudio, GlyphIcon } from './ui.tsx';

export interface Snapshot {
  site: Site;
  version: string;
  shelves: Record<string, Shelf>;
  waveforms: string[];
}
const documentTemplate = `<!doctype html><html><head><meta charset="utf-8"><link href="/style.css" rel="stylesheet"><link href="/listing.css" rel="stylesheet"><style id="tokens"></style><style>
html{scroll-behavior:auto;scrollbar-width:thin}*{animation:none!important;transition:none!important}
noscript{display:none}header{position:sticky}body{overflow-x:clip}.demo button,.demo input,.utilities,.contact-actions,.hero .actions{pointer-events:none}
</style></head><body id="home"></body></html>`;
function scrollToSection(doc: Document, section: string) {
  const target = doc.getElementById(section);
  const header = doc.querySelector('header')?.offsetHeight ?? 0;
  const top =
    target && section !== 'home'
      ? target.getBoundingClientRect().top + (doc.scrollingElement?.scrollTop ?? 0) - header
      : 0;
  doc.scrollingElement?.scrollTo({ top, behavior: 'instant' });
  if (section.startsWith('list-')) return;
  for (const a of doc.querySelectorAll('nav a')) {
    if (a.getAttribute('href') === '#' + section) a.setAttribute('aria-current', 'location');
    else a.removeAttribute('aria-current');
  }
}
export function Preview({
  snapshot,
  section,
  go,
  expanded,
  toggle,
}: {
  snapshot: Snapshot;
  section: string;
  go: (section: string) => void;
  expanded: boolean;
  toggle: () => void;
}) {
  const { site, mode, lang, t } = useStudio();
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 700px)').matches);
  const [ready, setReady] = useState(0);
  const container = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const locale = resolveLocale(site, lang);
  const shelf = snapshot.shelves[lang];
  const chosen = site.sections.filter(
    (k) => !site.hidden.includes(k) && (!(k === 'portfolio' || k === 'blog') || shelf[k].length),
  );
  const lists = availableCollections(site, shelf);
  const options = [
    ['home', locale.copy.home],
    ...(!site.hidden.includes('stack') && site.stack.length ? [['tech', t.tech]] : []),
    ...chosen.map((k) => [k, locale.copy[k]]),
    ...lists.map((key) => ['list-' + key, t.list + ' · ' + locale.copy[key]]),
  ];
  const selected = options.some(([key]) => key === section) ? section : 'home';
  // Use the same renderer as the static build, without granting scripts to the preview.
  const collection = lists.find((key) => 'list-' + key === selected);
  const html = renderBody(
    { collection, locale, locales: [locale], shelf, boot: '' },
    snapshot.waveforms,
  );
  const css = themeCss(site.theme);
  useLayoutEffect(() => {
    const host = container.current!,
      el = frame.current!;
    function resize() {
      const width = mobile ? 390 : 1280;
      const scale = Math.min(1, host.clientWidth / width);
      if (!scale) return;
      el.style.width = width + 'px';
      el.style.height = Math.max(100, host.clientHeight / scale) + 'px';
      el.style.transform = 'scale(' + scale + ')';
      el.style.left = (host.clientWidth - width * scale) / 2 + 'px';
      const doc = el.contentDocument;
      if (doc) scrollToSection(doc, selected);
    }
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();
    return () => observer.disconnect();
  }, [mobile, expanded, selected]);
  useLayoutEffect(() => {
    const doc = frame.current?.contentDocument;
    if (!doc?.getElementById('tokens')) return;
    doc.documentElement.lang = lang;
    doc.documentElement.dir = locale.rtl ? 'rtl' : 'ltr';
    const position = doc.scrollingElement?.scrollTop ?? 0;
    doc.body.innerHTML = html;
    if (collection) mountFilter(doc);
    doc.querySelectorAll('a,button,input,select,summary').forEach((el) => {
      if (
        !el.matches(
          '.browse a, .list-back, .list-links a, .list-filter input, .list-filter select, .list-empty button, summary',
        )
      )
        el.setAttribute('tabindex', '-1');
    });
    doc.scrollingElement?.scrollTo(0, position);
    doc.onclick = (e) => {
      const a = (e.target as HTMLElement)?.closest('a');
      if (!a) return;
      e.preventDefault();
      const target = a.getAttribute('href');
      if (target?.startsWith('#') && doc.getElementById(target.slice(1))) {
        scrollToSection(doc, target.slice(1));
        go(target.slice(1));
      }
      const toList = lists.find((key) => listingPath(lang, key) === target);
      if (toList) go('list-' + toList);
      if (target?.startsWith('/' + lang + '/#')) go(target.split('#')[1]);
      if (target === '/' + lang + '/') go('home');
    };
  }, [ready, lang, html]);
  useLayoutEffect(() => {
    const doc = frame.current?.contentDocument;
    const style = doc?.getElementById('tokens');
    if (!doc || !style) return;
    style.textContent = css;
    doc.documentElement.dataset.theme = mode;
  }, [ready, css, mode]);
  useEffect(() => {
    const doc = frame.current?.contentDocument;
    if (doc) {
      scrollToSection(doc, selected);
      let active = true;
      void doc.fonts.ready.then(() => {
        if (active) scrollToSection(doc, selected);
      });
      return () => {
        active = false;
      };
    }
  }, [selected, ready, lang, site.sections.join('-')]);
  return (
    <section class="preview" aria-label={t.live}>
      <div class="preview-bar">
        <label class="section-choice">
          <GlyphIcon name="eye" />
          <select
            aria-label={t.sections}
            value={selected}
            onChange={(e) => go(e.currentTarget.value)}
          >
            {options.map(([key, name]) => (
              <option key={key} value={key} dir="auto">
                {name}
              </option>
            ))}
          </select>
        </label>
        <div class="preview-tools">
          <div class="seg" role="group" aria-label={t.width}>
            <Tool
              name="monitor"
              label={t.desktop}
              active={!mobile}
              onClick={() => setMobile(false)}
            />
            <Tool name="mobile" label={t.mobile} active={mobile} onClick={() => setMobile(true)} />
          </div>
          <Modes />
          <Tool
            name={expanded ? 'close' : 'expand'}
            label={expanded ? t.close : t.expand}
            onClick={toggle}
          />
        </div>
      </div>
      <div class={'stage' + (mobile ? ' phone' : '')}>
        <div class="glass" ref={container}>
          <iframe
            sandbox="allow-same-origin"
            title={t.live}
            ref={frame}
            srcDoc={documentTemplate}
            onLoad={() => setReady((n) => n + 1)}
          />
        </div>
      </div>
    </section>
  );
}
