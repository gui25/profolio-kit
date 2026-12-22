import { sourceLocale, sourceLabel, checkLocale } from '../translation/source.ts';
import { render } from 'preact';
import { preferences } from '../../src/ui/settings.ts';
import { api, symbol, type Glyph } from './dom.ts';
import { languages, localName, type Messages } from './language.ts';
import type { Manifest, Applied, LanguageRow, Scope } from '../translation/service.ts';

import { browserAPI, supportFor, translateInBrowser, type Support } from './native.ts';
import type { Batch } from '../translation/batch.ts';

const consentKey = 'profolio:azure-fallback';
function approved() {
  try {
    return sessionStorage.getItem(consentKey) === 'enable';
  } catch {
    return false;
  }
}
const sampleText = languages[sourceLocale].manualProtection;
const pref = 'auto-translate';
export const automatic = () => preferences.read(pref) !== 'off';
export const setAutomatic = (on: boolean) => preferences.save(pref, on ? 'on' : 'off');

export interface TranslationDialog {
  ui: string;
  active: string;
  scope: Scope;
  auto: boolean;
  expected?: string;
  sync: (version: string) => Promise<void>;
  edit: (id: string) => void | Promise<void>;
}
function Icon({ name }: { name: Glyph }) {
  return <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: symbol(name) }} />;
}
function fieldLabel({ key, label }: { key: string; label: string }, t: Messages) {
  const parts = key.split('.');
  const field = parts.at(-1)!;
  const dictionary: Record<string, string> = {
    body: 'MDX',
    title: t.title,
    description: t.description,
    seoTitle: 'SEO · ' + t.title,
    seoDescription: 'SEO · ' + t.description,
    shareTitle: t.share + ' · ' + t.title,
    shareDescription: t.share + ' · ' + t.description,
    summary: t.summary,
    details: t.details,
    degree: t.degree,
    name: t.name,
    level: t.level,
    date: t.date,
    tags: t.tags,
    cover: t.cover,
    status: t.status,
    url: t.url,
    repository: t.repo,
  };
  if (parts[0] === 'text') return label;
  return (parts.length > 1 ? label + ' · ' : '') + (dictionary[field] ?? field);
}

/** One language per transaction. A stopped run resumes with only the remaining fields. */
export async function openTranslations({
  ui,
  active,
  scope,
  auto,
  expected,
  sync,
  edit,
}: TranslationDialog) {
  if (document.querySelector('.translation-dialog[open]')) return;
  const t = languages[ui];
  const dialog = document.createElement('dialog');
  dialog.className = 'translation-dialog';
  dialog.setAttribute('aria-labelledby', 'translation-title');
  document.body.append(dialog);
  let plan: Manifest | undefined;
  const native = browserAPI();
  let support = new Map<string, Support>();
  let azureAllowed = approved();
  let download: number | undefined;
  let sample = '';
  let paused = false;
  function canUseServer() {
    return (
      plan?.available && (plan.provider === 'ollama' || (plan.provider === 'azure' && azureAllowed))
    );
  }
  function supported(row: LanguageRow) {
    return support.has(row.id) || canUseServer();
  }
  function needsClick(row: LanguageRow) {
    const mode = support.get(row.id);
    return !!mode && mode.state !== 'available';
  }
  function progress(percent: number) {
    if (download !== percent) {
      download = percent;
      redraw();
    }
  }

  let source = expected;
  let working = false;
  let running = '';
  let completed = 0;
  let total = 0;
  let query = '';
  let error = '';
  let selected = '';
  let showPending = false;
  let failed: string[] = [];
  const abort = new AbortController();
  let controller: AbortController | undefined;
  const names = new Intl.DisplayNames([ui], { type: 'language' });
  const label = (id: string) => names.of(id) ?? id;
  const waiting = () => plan?.rows.filter((row) => row.pending > 0) ?? [];
  const isConflict = (e: unknown) => e instanceof Error && e.message === 'conflict';
  const closed = new Promise<void>((resolve) =>
    dialog.addEventListener(
      'close',
      () => {
        abort.abort();
        render(null, dialog);
        dialog.remove();
        resolve();
        if (selected) void edit(selected);
      },
      { once: true },
    ),
  );
  function close(id = '') {
    if (!working) {
      selected = id;
      dialog.close();
    }
  }
  function stop() {
    controller?.abort();
  }
  dialog.oncancel = (e) => {
    if (working) {
      e.preventDefault();
      stop();
    }
  };
  function redraw() {
    if (!abort.signal.aborted) render(<Window />, dialog);
  }
  async function inspect() {
    const snapshot = await api<Manifest>('translations', scope, abort.signal);
    if (source && source !== snapshot.version) throw Error('conflict');
    source = snapshot.version;
    plan = snapshot;
  }
  async function testTranslation() {
    const en = support.get(checkLocale);
    if (working || !native || !en) return;
    error = '';
    sample = '';
    working = true;
    running = checkLocale;
    total = 1;
    completed = 0;
    controller = new AbortController();
    redraw();
    try {
      const result = await translateInBrowser(
        native,
        en,
        async () => ({ texts: [sampleText], fingerprint: '' }),
        controller.signal,
        progress,
      );
      if (result.texts[0] === sampleText) throw Error('translationError');
      sample = result.texts[0];
    } catch (e) {
      if (!controller.signal.aborted)
        error = e instanceof DOMException ? t.packFailure : t.translationError;
    } finally {
      controller.abort();
      controller = undefined;
      running = '';
      working = false;
      download = undefined;
      redraw();
    }
  }
  async function check(start = false) {
    working = true;
    error = '';
    redraw();
    try {
      await inspect();
      if (abort.signal.aborted) return;
      if (start && !waiting().length) {
        dialog.close();
        return;
      }
      if (!plan?.version) return;
      support = await supportFor(
        native,
        plan.rows.map((row) => row.id),
      );
      const ready = waiting().filter((row) => supported(row) && !needsClick(row));
      if (start && ready.length) {
        working = false;
        await run(ready);
      }
    } catch (e) {
      plan = undefined;
      error = isConflict(e) ? t.conflict : t.translationError;
    } finally {
      working = false;
      redraw();
    }
  }
  async function run(rows: LanguageRow[], reset?: string) {
    if (working || !plan || !rows.length) return;
    rows = rows.filter(supported).sort((a, b) => Number(needsClick(b)) - Number(needsClick(a)));
    if (!rows.length) return;
    paused = false;
    let nativeFailure = false;
    sample = '';
    if (reset && !window.confirm(t.overwriteTranslation)) return;
    working = true;
    failed = [];
    error = '';
    completed = 0;
    total = rows.length;
    controller = new AbortController();
    const signal = controller.signal;
    let modified = false;
    try {
      for (const row of rows) {
        if (signal.aborted) break;
        running = row.id;
        download = undefined;
        redraw();
        try {
          const task = { scope, target: row.id, version: source, revision: row.revision, reset };
          let result: Applied;
          const mode = support.get(row.id);
          if (native && mode) {
            const browser = await translateInBrowser(
              native,
              mode,
              () => api<Batch>('translation-segments', task, signal),
              signal,
              progress,
            );
            result = await api<Applied>('translate', { ...task, browser }, signal);
          } else {
            if (!canUseServer()) continue;
            result = await api<Applied>('translate', { ...task, provider: plan.provider }, signal);
          }
          source = result.version;
          modified = true;
          if (reset) row.manual = row.manual.filter((f) => f.key !== reset);
          else row.pending = 0;
          row.present = true;
          row.revision = result.revision;
        } catch (e) {
          if (signal.aborted) break;
          if (isConflict(e)) throw e;
          if (e instanceof Error && e.name === 'NotAllowedError') {
            paused = true;
            break;
          }
          if (e instanceof DOMException) {
            nativeFailure = true;
            if (e.name === 'NotSupportedError') support.delete(row.id);
          }
          failed.push(row.id);
          if (e instanceof TypeError || (e instanceof Error && e.message === 'engineOffline'))
            break;
        }
        completed++;
      }
      if (signal.aborted) {
        // Cancellation can race an atomic save. Re-read the committed revision.
        const latest = await api<Manifest>('translations', scope);
        if (latest.version !== source && scope.kind === 'site') {
          modified = true;
          source = latest.version;
        }
        plan = latest;
      } else await inspect();
      if (modified && source) await sync(source);
      if (failed.length)
        error = (nativeFailure ? t.packFailure : t.translationError) + ' ' + failed.join(', ');
    } catch (e) {
      error = isConflict(e) ? t.conflict : t.translationError;
      plan = undefined;
    } finally {
      controller?.abort();
      download = undefined;
      controller = undefined;
      running = '';
      working = false;
      redraw();
    }
  }
  function Window() {
    const matches = (row: LanguageRow) =>
      [row.id, label(row.id), localName(row.id)]
        .join(' ')
        .toLocaleLowerCase(ui)
        .includes(query.trim().toLocaleLowerCase(ui));
    const rows =
      plan?.rows.filter(
        (row) => matches(row) && (!showPending || row.pending || failed.includes(row.id)),
      ) ?? [];
    const pending = waiting().length;
    const count = plan?.rows.length ?? 29;
    const runnable = waiting().filter(supported);
    const missing = plan?.rows.filter((row) => !supported(row)) ?? [];
    const hint =
      paused || runnable.some(needsClick) || support.get(checkLocale)?.state === 'downloadable';
    return (
      <>
        <div class="tr-head">
          <div class="tr-name">
            <div class="tr-brand">
              <Icon name="translate" />
            </div>
            <div>
              <h2 id="translation-title">{t.translations}</h2>
              <div class="tr-sub">
                <bdi lang={sourceLocale}>{sourceLabel}</bdi>
                <span aria-hidden="true"> → </span>
                {count} {t.spoken} · SEO
              </div>
            </div>
          </div>
          <button
            type="button"
            class="tr-icon"
            title={t.close}
            aria-label={t.close}
            disabled={working}
            onClick={() => close()}
          >
            <Icon name="close" />
          </button>
        </div>
        <div class="tr-controls">
          <label>
            <input
              type="checkbox"
              role="switch"
              checked={automatic()}
              onChange={(e) => {
                setAutomatic(e.currentTarget.checked);
                redraw();
              }}
            />
            {t.autoTranslate} · {sourceLabel}
          </label>
          <p>{t.manualProtection}</p>
          {plan && !plan.version ? (
            <div class="tr-help">
              {t.sourceFirst}
              <button type="button" onClick={() => close(sourceLocale)}>
                <Icon name="plus" />
                {t.add} · {sourceLabel}
              </button>
            </div>
          ) : plan?.version ? (
            <div class="tr-native">
              <div class="tr-method">
                <div>
                  <strong>{t.nativeBrowser}</strong>{' '}
                  <bdi>
                    {support.size} / {count}
                  </bdi>
                  {plan.provider === 'ollama' && plan.available && <span> + Ollama</span>}
                </div>
                {support.has(checkLocale) ? (
                  <button type="button" disabled={working} onClick={() => void testTranslation()}>
                    {t.verify} · {checkLocale.toUpperCase()}
                  </button>
                ) : (
                  <button type="button" disabled={working} onClick={() => void check()}>
                    {t.verify}
                  </button>
                )}
              </div>
              {!support.size ? (
                <p>{t.noBrowser}</p>
              ) : hint ? (
                <p role={paused ? 'status' : undefined}>{t.packHint}</p>
              ) : null}
              {sample && (
                <p role="status" class="tr-sample">
                  <span lang={sourceLocale}>{sampleText}</span> →{' '}
                  <bdi lang={checkLocale}>{sample}</bdi>
                </p>
              )}
              {!!support.size && missing.length > 0 && missing.length <= 5 && (
                <p class="tr-missing">
                  {t.unsupported} · {missing.map((r) => label(r.id)).join(' · ')}
                </p>
              )}
              {plan.provider === 'azure' && plan.available && support.size < count && (
                <label class="tr-consent">
                  <input
                    type="checkbox"
                    disabled={working}
                    checked={azureAllowed}
                    onChange={(e) => {
                      azureAllowed = e.currentTarget.checked;
                      try {
                        if (azureAllowed) sessionStorage.setItem(consentKey, 'enable');
                        else sessionStorage.removeItem(consentKey);
                      } catch {
                        /* Permission lasts only for this dialog when storage is disabled. */
                      }
                      redraw();
                    }}
                  />
                  {t.azureConsent}
                </label>
              )}
              {plan.provider === 'ollama' && !plan.available && (
                <p>
                  {t.modelSetup} <code dir="ltr">ollama pull translategemma:4b</code>
                </p>
              )}
            </div>
          ) : null}
          {error && (
            <p class="tr-error" role="alert">
              {error}
            </p>
          )}
          {plan?.version && (
            <div class="tr-filter">
              <label>
                <Icon name="search" />
                <input
                  type="search"
                  placeholder={t.search}
                  aria-label={t.search}
                  value={query}
                  onInput={(e) => {
                    query = e.currentTarget.value;
                    redraw();
                  }}
                />
              </label>
              <button
                type="button"
                aria-pressed={showPending}
                onClick={() => {
                  showPending = !showPending;
                  redraw();
                }}
              >
                {t.pending} · {pending}
              </button>
            </div>
          )}
        </div>
        <div class="tr-list" role="region" aria-label={t.spoken} tabIndex={0}>
          {plan?.version && !rows.length && <p>{t.empty}</p>}
          {plan?.version &&
            rows.map((row) => {
              const name = label(row.id);
              const status = row.removed
                ? t.trash
                : failed.includes(row.id)
                  ? t.invalid
                  : !row.pending
                    ? t.currentTranslation
                    : !supported(row)
                      ? t.unsupported
                      : needsClick(row)
                        ? t.pack
                        : !support.has(row.id) && plan?.provider === 'azure'
                          ? 'Azure · ' + row.pending
                          : t.pending + ' · ' + row.pending;
              return (
                <div key={row.id} class={'tr-row' + (active === row.id ? ' tr-active' : '')}>
                  <div class="tr-line">
                    <code dir="ltr">{row.id}</code>
                    <span class="tr-locale">{name}</span>
                    <span class={'tr-state' + (row.pending ? ' tr-wait' : '')}>
                      {running === row.id
                        ? download !== undefined && download < 100
                          ? download + '%'
                          : '…'
                        : status}
                    </span>
                    <button
                      type="button"
                      class="tr-icon"
                      aria-label={t.translate + ' · ' + name}
                      title={t.translate}
                      disabled={working || !supported(row) || !row.pending}
                      onClick={() => void run([row])}
                    >
                      <Icon name="translate" />
                    </button>
                    <button
                      type="button"
                      class="tr-icon"
                      aria-label={(row.present ? t.edit : t.add) + ' · ' + name}
                      title={row.present ? t.edit : t.add}
                      disabled={working || row.removed}
                      onClick={() => close(row.id)}
                    >
                      <Icon name={row.present ? 'edit' : 'plus'} />
                    </button>
                  </div>
                  {row.manual.length > 0 && (
                    <details>
                      <summary>
                        {t.manual} · {row.manual.length}
                      </summary>
                      {row.manual.map((f) => (
                        <div class="tr-protected" key={f.key}>
                          <bdi>{fieldLabel(f, t)}</bdi>
                          <button
                            type="button"
                            title={t.reset}
                            aria-label={t.reset + ' · ' + fieldLabel(f, t)}
                            disabled={working || !supported(row)}
                            onClick={() => void run([row], f.key)}
                          >
                            <Icon name="restore" />
                            {t.reset}
                          </button>
                        </div>
                      ))}
                    </details>
                  )}
                </div>
              );
            })}
        </div>
        <div class="tr-bottom">
          <div class="tr-progress" role="status">
            {running ? (
              <>
                <span>
                  <bdi>{label(running)}</bdi> ·{' '}
                  {download !== undefined && download < 100
                    ? download + '%'
                    : completed + ' / ' + total}
                </span>
                <progress
                  max={download !== undefined && download < 100 ? 100 : total}
                  value={download !== undefined && download < 100 ? download : completed}
                  aria-label={t.translations}
                />
              </>
            ) : working ? (
              '…'
            ) : plan?.version ? (
              pending ? (
                t.pending + ' · ' + pending + ' / ' + count
              ) : (
                t.currentTranslation + ' · ' + count
              )
            ) : (
              sourceLabel
            )}
          </div>
          {working ? (
            <button type="button" class="tr-submit" disabled={!controller} onClick={stop}>
              {t.stop}
            </button>
          ) : runnable.length ? (
            <button type="button" class="tr-submit" onClick={() => void run(waiting())}>
              <Icon name="translate" />
              {t.translate} · {runnable.length}
            </button>
          ) : (
            <button type="button" class="tr-submit" onClick={() => close()}>
              {t.close}
            </button>
          )}
        </div>
      </>
    );
  }
  redraw();
  dialog.showModal();
  await check(auto);
  return closed;
}
