import { sourceLocale } from '../../translation/source.ts';
import { openTranslations, automatic } from '../translations.tsx';
import { render } from 'preact';
import { useEffect, useState, useRef } from 'preact/hooks';
import { api } from '../dom.ts';
import { preferences } from '../../../src/ui/settings.ts';
import { siteSchema, type Site } from '../../../src/site/schema.ts';
import { initialLanguage, setLocale, languages } from '../language.ts';
import { GlyphIcon, Studio, Language, Tool, type Change } from './ui.tsx';
import { Themes } from './themes.tsx';
import { Content, sectionFor, type Panel } from './content.tsx';
import { Preview, type Snapshot } from './preview.tsx';
import { begin, record, step } from './history.ts';

function sourceFields(site: Site) {
  const id = sourceLocale;
  const { title, description, shareTitle, shareDescription } = site.seo[id];
  return JSON.stringify([
    site.texts[id],
    title,
    description,
    shareTitle,
    shareDescription,
    ...[...site.jobs, ...site.languages, ...site.schools].map((r) => r.values[id]),
  ]);
}
function Settings({ snapshot }: { snapshot: Snapshot }) {
  const [ui, setUi] = useState(initialLanguage);
  const t = languages[ui];
  const stored = preferences.read('content-language');
  const [lang, setLang] = useState(
    stored && Object.hasOwn(snapshot.site.texts, stored) ? stored : sourceLocale,
  );
  const [history, setHistory] = useState(() => begin(snapshot.site));
  const site = history.current;
  const live = useRef(site);
  live.current = site;
  const [saved, setSaved] = useState<{ site: Site; version: string }>(snapshot);
  const [mode, setMode] = useState(site.theme.initial);
  const [themes, setThemes] = useState(location.hash === '#themes');
  const [panel, setPanel] = useState<Panel | null>(null);
  const [section, go] = useState('home');
  const [expanded, setExpanded] = useState(false);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const scroll = useRef<HTMLDivElement>(null);
  const discard = useRef<HTMLDialogElement>(null);
  const changed = site !== saved.site && JSON.stringify(site) !== JSON.stringify(saved.site);
  function language(ui: string) {
    setLocale(ui);
    setUi(ui);
  }
  const change: Change = (recipe, key) => {
    setError('');
    setHistory((h) => record(h, recipe, key));
  };
  function move(back: boolean) {
    setError('');
    setHistory((h) => step(h, back));
  }
  function navigate(page: Panel | null) {
    setPanel(page);
    if (page) go(sectionFor[page]);
    scroll.current?.scrollTo(0, 0);
    requestAnimationFrame(() => {
      const heading = scroll.current?.querySelector('h1');
      if (heading) {
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }
    });
  }
  function tab(open: boolean) {
    window.history.replaceState(null, '', open ? '#themes' : '#content');
    setThemes(open);
    scroll.current?.scrollTo(0, 0);
    if (!open) navigate(null);
  }
  function validate() {
    const draft = structuredClone(site);
    for (const row of draft.jobs) {
      row.tech = row.tech.filter((v) => v.trim());
      for (const text of Object.values(row.values))
        text.details = text.details.filter((v) => v.trim());
    }
    const result = siteSchema.safeParse(draft);
    if (result.success) return result.data;
    const { path } = result.error.issues[0];
    const [group, index] = path.map(String);
    const targets: Record<string, Panel> = {
      jobs: 'career',
      schools: 'training',
      languages: 'spoken',
      stack: 'tech',
      icons: 'brand',
      seo: path.includes('resume') ? 'start' : 'seo',
      texts: 'labels',
      player: 'player',
      email: 'contact',
      linkedin: 'contact',
    };
    const locale = path.map(String).find((item) => Object.hasOwn(languages, item));
    if (locale) setLang(locale);
    setThemes(false);
    navigate(targets[group] ?? 'start');
    const labels: Record<string, string> = {
      jobs: t.career,
      schools: t.training,
      languages: t.spoken,
      stack: t.tech,
      icons: t.icons,
      seo: 'SEO',
      texts: t.labels,
      player: t.player,
      email: t.email,
      linkedin: t.url,
      name: t.name,
      timezone: t.zone,
    };
    const detail: Record<string, string> = {
      start: t.from,
      end: t.to,
      title: t.role,
      summary: t.summary,
      degree: t.degree,
      company: t.company,
      years: t.period,
      name: t.name,
      level: t.level,
      resume: t.resume,
      tag: 'BCP 47',
    };
    const key = String(path.at(-1) ?? '');
    setError(
      [
        t.failed,
        labels[group],
        Number.isInteger(Number(index)) ? Number(index) + 1 : '',
        locale,
        detail[key],
      ]
        .filter(Boolean)
        .join(' · '),
    );
    requestAnimationFrame(() => {
      const node = scroll.current;
      const item = node?.querySelectorAll<HTMLDetailsElement>('.list-row details')[Number(index)];
      if (item) item.open = true;
      const invalid = (item ?? node)?.querySelector<HTMLInputElement>(':invalid');
      if (invalid) {
        const hidden = invalid.closest('details');
        if (hidden) hidden.open = true;
        invalid.focus();
        invalid.reportValidity();
      }
    });
  }
  function translations(auto = false, expected = saved.version) {
    if (changed && !auto) {
      setNotice(t.saveFirst);
      return;
    }
    void openTranslations({
      ui,
      active: lang,
      scope: { kind: 'site' },
      auto,
      expected,
      async sync(version) {
        const next = await api<{ site: Site; version: string }>('site-snapshot');
        if (next.version !== version) throw Error('conflict');
        setSaved(next);
        setHistory((h) => ({ ...h, current: next.site, group: '', future: [] }));
      },
      edit(id) {
        setLang(id);
        if (themes) tab(false);
      },
    });
  }
  async function save() {
    if (busy || !changed) return;
    const clean = validate();
    if (!clean) return;
    setBusy(true);
    try {
      const result = await api<{ version: string; site: Site }>('site-save', {
        site: clean,
        version: saved.version,
      });
      setSaved(result);
      setHistory((h) => ({
        ...h,
        current: h.current === site ? result.site : h.current,
        group: '',
      }));
      setNotice(t.saved + ' · ' + t.nextBuild);
      if (
        live.current === site &&
        automatic() &&
        sourceFields(saved.site) !== sourceFields(result.site)
      )
        translations(true, result.version);
      setError('');
    } catch (e) {
      setError(e instanceof Error && e.message === 'conflict' ? t.conflict : t.failed);
    } finally {
      setBusy(false);
    }
  }
  async function view() {
    if (busy || changed) return;
    if (document.documentElement.hasAttribute('data-cloud')) {
      document.dispatchEvent(new CustomEvent('studio:review', { detail: ui }));
      return;
    }
    setBusy(true);
    setNotice(t.building);
    try {
      await api('build');
      location.assign('/' + lang + '/');
    } catch {
      setError(t.failed);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    setLocale(ui);
    document.title = (themes ? t.themes : t.site) + ' · Profolio Studio';
  }, [ui, themes]);
  useEffect(() => {
    preferences.save('content-language', lang);
  }, [lang]);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 4200);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    const unload = (e: BeforeUnloadEvent) => {
      if (changed) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    const shortcuts = (e: KeyboardEvent) => {
      if (document.querySelector('.translation-dialog[open]')) return;
      if (e.key === 'Escape' && expanded) {
        setExpanded(false);
        return;
      }
      if (!(e.ctrlKey || e.metaKey) || discard.current?.open) return;
      const key = e.key.toLowerCase();
      if (key === 's') {
        e.preventDefault();
        void save();
      }
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (key === 'z' || key === 'y') {
        e.preventDefault();
        move(key === 'z' && !e.shiftKey);
      }
    };
    window.addEventListener('beforeunload', unload);
    window.addEventListener('keydown', shortcuts);
    return () => {
      window.removeEventListener('beforeunload', unload);
      window.removeEventListener('keydown', shortcuts);
    };
  });
  return (
    <Studio.Provider value={{ site, change, t, lang, ui, mode, setMode, alert: setNotice }}>
      <div class={'workspace' + (expanded ? ' expanded' : '')}>
        <header class="top">
          <a class="wordmark" href="/" aria-label={'Profolio Studio · ' + t.library}>
            <b>
              P<span>.</span>
            </b>
            <i />
            Studio
          </a>
          <a class="library-link" href="/">
            <GlyphIcon name="library" />
            {t.library}
          </a>
          <div class="top-actions">
            <Language label={t.uiLang} onChange={language} value={ui} />
            <div class="history">
              <Tool
                name="undo"
                label={t.undo}
                disabled={busy || !history.past.length}
                onClick={() => move(true)}
              />
              <Tool
                name="redo"
                label={t.redo}
                disabled={busy || !history.future.length}
                onClick={() => move(false)}
              />
            </div>
            <span class="status" role="status">
              {changed ? t.dirty : t.saved}
            </span>
            {changed ? (
              <Tool name="restore" label={t.revert} onClick={() => discard.current?.showModal()} />
            ) : (
              <button
                type="button"
                class="simple build"
                title={t.view}
                aria-label={t.view}
                onClick={() => void view()}
                disabled={busy}
              >
                <GlyphIcon name="monitor" />
                <span>{t.view}</span>
              </button>
            )}
            <button
              type="button"
              class="primary"
              disabled={busy || !changed}
              onClick={() => void save()}
            >
              <GlyphIcon name={changed ? 'save' : 'check'} />
              {busy ? t.saving : t.save}
            </button>
          </div>
        </header>
        <main class="workspace-body">
          <aside class="sidebar" hidden={expanded} aria-label={t.site}>
            <nav class="tabs" aria-label={t.site}>
              <button type="button" aria-pressed={!themes} onClick={() => tab(false)}>
                <GlyphIcon name="edit" />
                {t.content}
              </button>
              <button type="button" aria-pressed={themes} onClick={() => tab(true)}>
                <GlyphIcon name="palette" />
                {t.appearance}
              </button>
            </nav>
            <div class="language-line">
              <Language label={t.contentLang} value={lang} onChange={setLang} />
              <button
                class="language-hub"
                type="button"
                disabled={busy}
                onClick={() => translations()}
              >
                <GlyphIcon name="translate" />
                {t.translations}
              </button>
            </div>
            {error && (
              <div class="error" role="alert">
                {error}
              </div>
            )}
            <div class="scroll" ref={scroll} inert={busy}>
              {themes ? <Themes /> : <Content panel={panel} navigate={navigate} go={go} />}
            </div>
          </aside>
          <Preview
            snapshot={snapshot}
            section={section}
            go={go}
            expanded={expanded}
            toggle={() => setExpanded((open) => !open)}
          />
        </main>
      </div>
      <dialog ref={discard} aria-label={t.discardTitle}>
        <h2>{t.discardTitle}</h2>
        <p class="note">{t.discardBody}</p>
        <div class="dialog-actions">
          <button type="button" class="simple" autoFocus onClick={() => discard.current?.close()}>
            {t.cancel}
          </button>
          <button
            type="button"
            class="primary danger"
            onClick={() => {
              setHistory(begin(saved.site));
              setError('');
              discard.current?.close();
            }}
          >
            {t.discard}
          </button>
        </div>
      </dialog>
      <div role="status" class="toast" hidden={!notice}>
        {notice}
      </div>
    </Studio.Provider>
  );
}
async function mount() {
  const root = document.getElementById('app')!;
  try {
    const snapshot = await api<Snapshot>('settings');
    root.replaceChildren();
    render(<Settings snapshot={snapshot} />, root);
  } catch (e) {
    root.textContent = e instanceof Error ? e.message : languages[initialLanguage].failed;
  } finally {
    root.removeAttribute('aria-busy');
  }
}
void mount();
