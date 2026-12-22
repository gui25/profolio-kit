import {
  cloudText,
  initialLanguage,
  languages,
  localName,
  setLocale,
} from '../../studio/client/language.ts';
import { api } from '../../studio/client/dom.ts';
import { escapeHtml as esc } from '../../src/profile.ts';

type Review = {
  main: string;
  draft: string | null;
  repo: string;
  changes: { action: 'add' | 'edit' | 'delete'; path: string }[];
};
const root = document.documentElement;
const login = '/api/studio?op=login';
const guide = __TEMPLATE_REPO__
  ? 'https://github.com/' + __TEMPLATE_REPO__ + '/blob/main/docs/cloud-studio.md'
  : '/guide.txt';
declare const __TEMPLATE_REPO__: string;
function gate(issue: string) {
  const id = initialLanguage,
    t = languages[id],
    c = cloudText(id);
  setLocale(id);
  const setup = issue === 'setup' || issue === 'repository';
  const denied = location.search.includes('denied=1') || issue === 'github';
  const register = new URL('https://github.com/settings/apps/new');
  register.search = new URLSearchParams({
    name: ('Profolio-' + location.hostname.split('.')[0]).slice(0, 34),
    url: location.origin,
    'callback_urls[]': location.origin + '/api/studio',
    public: 'false',
    webhook_active: 'false',
    contents: 'write',
  }).toString();
  document.title = 'Profolio Studio · ' + c.private;
  document.body.innerHTML = `<main class="cloud-gate">
 <header><strong>P<span>.</span></strong> Studio
 <select aria-label="${esc(t.uiLang)}"></select></header>
 <section><div class="cloud-line" aria-hidden="true"><b>01</b><i></i><b>02</b><i></i><b>03</b></div>
 <p>${esc(c.private)} &nbsp; / &nbsp; Vercel</p>
 <h1>${esc(setup ? c.setup : denied ? c.expired : c.login)}</h1>
 ${
   setup
     ? `<ol><li>Vercel Authentication <code>All Deployments</code></li>
 <li><a class="cloud-register" href="${esc(register.href)}" target="_blank" rel="noopener noreferrer">GitHub App ↗</a><code>${esc(location.origin)}/api/studio</code></li>
 <li>Vercel <code>Environment Variables · Production</code></li></ol>`
     : ''
 }
 ${denied ? '<p role="alert">GitHub · ' + esc(t.failed) + '</p>' : ''}
 <a class="cloud-btn" href="${setup ? guide : login}">${esc(setup ? c.guide : c.login)} <span aria-hidden="true">↗</span></a>
 ${setup ? '' : `<a href="${guide}">${esc(c.guide)}</a>`}
 </section></main>`;
  const select = document.querySelector('select')!;
  for (const lang of Object.keys(languages)) select.add(new Option(localName(lang), lang));
  select.value = id;
  select.onchange = () => {
    setLocale(select.value);
    location.reload();
  };
  root.dataset.cloud = 'login';
}
function panel(title: string) {
  const dialog = document.createElement('dialog');
  const opener = document.activeElement;
  dialog.className = 'cloud-review';
  dialog.setAttribute('aria-labelledby', 'cloud-title');
  dialog.innerHTML = `<h2 id="cloud-title">${esc(title)}</h2><div role="status" aria-live="polite"></div><footer></footer>`;
  document.body.append(dialog);
  dialog.addEventListener('close', () => {
    dialog.remove();
    if (opener instanceof HTMLElement) opener.focus();
  });
  const body = dialog.querySelector('div')!;
  const footer = dialog.querySelector('footer')!;
  function button(text: string, action: () => void, primary = false) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    if (primary) b.className = 'cloud-btn';
    b.onclick = action;
    footer.append(b);
    return b;
  }
  return { dialog, body, button, footer };
}
async function review(id: string) {
  const c = cloudText(id),
    t = languages[id] ?? languages.en;
  const { dialog, body, button, footer } = panel(c.review);
  const close = button(t.cancel, () => dialog.close());
  body.textContent = 'GitHub…';
  dialog.showModal();
  try {
    const result = await api<Review>('review');
    if (!dialog.open) return;
    body.innerHTML = `<p><bdi>${esc(result.repo)} · main</bdi></p>`;
    if (result.changes.length) {
      const list = document.createElement('ul');
      for (const item of result.changes) {
        const li = document.createElement('li');
        li.innerHTML = `<span>${esc(t[item.action])}</span><bdi>${esc(item.path)}</bdi>`;
        list.append(li);
      }
      body.append(list);
      const history = document.createElement('a');
      history.href = 'https://github.com/' + result.repo + '/commits/profolio-studio/';
      history.target = '_blank';
      history.rel = 'noopener noreferrer';
      history.textContent = 'GitHub ↗';
      body.append(history);
      const publish = button(
        c.publish + ' · ' + result.changes.length,
        async () => {
          publish.disabled = true;
          close.disabled = true;
          dialog.oncancel = (e) => e.preventDefault();
          publish.textContent = t.saving;
          try {
            const { sha } = await api<{ sha: string }>('publish', {
              draft: result.draft,
              main: result.main,
            });
            body.innerHTML = `<p>${esc(c.sent)}</p><a target="_blank" rel="noopener noreferrer" href="https://github.com/${esc(result.repo)}/commit/${esc(sha)}">GitHub · ${esc(sha.slice(0, 7))} ↗</a>`;
          } catch (error) {
            body.textContent =
              error instanceof Error && error.message === 'conflict' ? t.conflict : t.failed;
          } finally {
            publish.remove();
            close.disabled = false;
            close.textContent = t.close;
            dialog.oncancel = null;
            close.focus();
          }
        },
        true,
      );
    } else {
      body.append(c.empty);
      close.textContent = t.close;
    }
  } catch (error) {
    body.textContent =
      error instanceof Error && error.message === 'conflict' ? t.conflict : t.failed;
  }
  if (dialog.open) {
    const out = button(c.logout, async () => {
      await api('logout');
      location.replace('/');
    });
    footer.prepend(out);
    out.className = 'cloud-out';
  }
}
async function boot() {
  try {
    await api('session');
  } catch (error) {
    gate(error instanceof Error ? error.message : 'auth');
    return;
  }
  root.dataset.cloud = 'ready';
  const script = document.createElement('script');
  script.src = location.pathname.startsWith('/site') ? '/settings.js' : '/studio.js';
  document.body.append(script);
  document.addEventListener(
    'studio:review',
    (event) => void review((event as CustomEvent<string>).detail || initialLanguage),
  );
  document.addEventListener('studio:expired', () => {
    if (document.querySelector('.cloud-expired')) return;
    const a = document.createElement('a');
    a.href = login;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.className = 'cloud-btn cloud-expired';
    a.textContent = cloudText(initialLanguage).expired;
    document.body.append(a);
    a.focus();
    window.addEventListener(
      'focus',
      async () => {
        try {
          await api('session');
          a.remove();
        } catch {
          /* Keep the login action available. */
        }
      },
      { once: true },
    );
  });
}
void boot();
