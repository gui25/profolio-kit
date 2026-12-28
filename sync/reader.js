// Shared by the protected Studio preview and the static public site.
const words = {
  ar: ['المدونة', 'اختر اللغة'],
  bn: ['ব্লগ', 'ভাষা বেছে নিন'],
  cs: ['Blog', 'Vybrat jazyk'],
  da: ['Blog', 'Vælg sprog'],
  de: ['Blog', 'Sprache wählen'],
  en: ['Blog', 'Choose language'],
  es: ['Blog', 'Elegir idioma'],
  fa: ['وبلاگ', 'انتخاب زبان'],
  fi: ['Blogi', 'Valitse kieli'],
  fr: ['Blog', 'Choisir la langue'],
  he: ['בלוג', 'בחירת שפה'],
  hi: ['ब्लॉग', 'भाषा चुनें'],
  id: ['Blog', 'Pilih bahasa'],
  it: ['Blog', 'Scegli la lingua'],
  ja: ['ブログ', '言語を選択'],
  ko: ['블로그', '언어 선택'],
  ms: ['Blog', 'Pilih bahasa'],
  nb: ['Blogg', 'Velg språk'],
  nl: ['Blog', 'Taal kiezen'],
  pl: ['Blog', 'Wybierz język'],
  'pt-BR': ['Blog', 'Escolher idioma'],
  ro: ['Blog', 'Alege limba'],
  ru: ['Блог', 'Выбрать язык'],
  sv: ['Blogg', 'Välj språk'],
  th: ['บล็อก', 'เลือกภาษา'],
  tr: ['Blog', 'Dil seçin'],
  uk: ['Блог', 'Вибрати мову'],
  vi: ['Blog', 'Chọn ngôn ngữ'],
  'zh-CN': ['博客', '选择语言'],
  'zh-TW': ['部落格', '選擇語言'],
};

const styles = `
header nav{align-items:center}
header nav>a[aria-current]{text-decoration:underline;text-decoration-thickness:3px;text-decoration-color:var(--a);text-underline-offset:.45em}
.locale summary{cursor:pointer;min-height:44px;line-height:1.5;padding:.65rem 1rem;border:1px solid var(--line);border-radius:1.6rem}
.locale summary:focus-visible{outline:3px solid currentColor;outline-offset:4px}
header:has(.locale[open]) nav, .locale[open]{width:100%}
.locale[open] summary{width:fit-content}
.locale div{display:flex;gap:.5rem;flex-wrap:wrap;padding-block:1rem}
.locale a{border:1px solid var(--line);padding:.6rem .9rem;border-radius:.8rem}
.locale [aria-current]{background:color-mix(in srgb,var(--a) 17%,transparent);font-weight:bold}
.journal{width:min(89%,64rem);padding-block:clamp(2rem,7vw,6rem)}
.journal h1{font-size:clamp(2.2rem,6vw,5rem);margin:0 0 .7em;line-height:1.12;text-transform:none;letter-spacing:-.04em}
.journal h1:after{content:none}
.journal ol{list-style:none;padding:0;margin:0}
.journal li a{display:grid;grid-template-columns:10rem auto;gap:1.2rem;align-items:baseline;padding-block:1.65rem;border-block-start:1px solid var(--line)}
.journal li a:hover{text-decoration:none}
.journal li a:hover h2{text-decoration:underline;text-underline-offset:.15em}
.journal h2{margin:0 0 .28em;font:inherit;font-weight:600;font-size:clamp(1.4rem,3vw,2.2rem);line-height:1.2;letter-spacing:-.03em;text-transform:none;text-align:start}
.journal time{font-size:.9rem;font-variant-numeric:tabular-nums}
.journal article{max-width:46rem;margin-inline:auto}
.journal article p{white-space:pre-wrap;line-height:1.78;font-size:clamp(1.05rem,1.6vw,1.23rem);opacity:1}
.journal article time{display:block;padding-inline-start:.9rem;border-inline-start:4px solid var(--a);margin-bottom:1.5rem}
.journal article a{display:inline-block;border:1px solid var(--line);padding:.7rem 1.3rem;border-radius:2rem;margin-top:2.5rem}
@media(max-width:640px){.journal li a{grid-template-columns:1fr;gap:.6rem}header nav>a{min-height:44px;display:inline-flex;align-items:center}}
`;

export function resolveReader(data, query) {
  const params = new URLSearchParams(query);
  const profiles = new Map([[data.lang, data], ...Object.entries(data.translations || {})]);
  const profile = profiles.get(params.get('lang')) || data;
  const lang = profile.lang;
  const published = (data.posts || []).filter(
    (p) => !p.standalone && p.draft === false && profiles.has(p.lang),
  );
  const posts = published
    .filter((p) => p.lang === lang)
    .sort((a, b) => b.date.localeCompare(a.date));
  const blog = posts.length > 0 && (params.has('blog') || params.has('post'));
  const post = posts.find((p) => p.slug === params.get('post'));
  function languageLink(code) {
    const target = new URLSearchParams({ lang: code });
    const local = published.filter((p) => p.lang === code);
    if (post && local.some((p) => p.slug === post.slug)) target.set('post', post.slug);
    else if (blog && local.length) target.set('blog', '');
    return '?' + target;
  }
  return { profile, posts, blog, post, codes: [...profiles.keys()], languageLink };
}

export function renderReader(data, query, renderSite, languages) {
  const { profile, posts, blog, post, codes, languageLink } = resolveReader(data, query);
  const { lang } = profile;
  const dom = new DOMParser().parseFromString(renderSite(profile), 'text/html');
  if (codes.length === 1 && !posts.length) return dom;
  const [title, choose] = words[lang] || words.en;
  const home = '?lang=' + encodeURIComponent(lang);
  const index = home + '&blog';
  function append(parent, tag, text) {
    const el = dom.createElement(tag);
    if (text !== undefined) el.textContent = text;
    parent.append(el);
    return el;
  }
  function link(parent, target, label) {
    const a = append(parent, 'a', label);
    a.setAttribute('href', target);
    return a;
  }
  append(dom.head, 'style', styles);
  const header = dom.querySelector('header');
  const nav = header.querySelector('nav') || append(header, 'nav');
  if (blog) {
    for (const a of header.querySelectorAll('a[href^="#"]')) {
      const anchor = a.getAttribute('href');
      a.setAttribute('href', home + (anchor === '#home' ? '' : anchor));
    }
  }
  if (posts.length) {
    const a = link(nav, index, title);
    if (blog) a.setAttribute('aria-current', post ? 'location' : 'page');
  }
  if (codes.length > 1) {
    const picker = append(nav, 'details');
    picker.className = 'locale';
    const summary = append(picker, 'summary', languages[lang]);
    summary.setAttribute('aria-label', choose + ' · ' + languages[lang]);
    const options = append(picker, 'div');
    for (const code of codes) {
      const item = link(options, languageLink(code), languages[code]);
      item.setAttribute('lang', code);
      item.setAttribute('dir', 'auto');
      item.setAttribute('hreflang', code);
      if (code === lang) item.setAttribute('aria-current', 'true');
    }
  }
  if (!blog) return dom;
  const main = dom.querySelector('main');
  main.replaceChildren();
  main.className = 'journal';
  dom.title = (post?.title || title) + ' — ' + profile.name;
  const format = new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeZone: 'UTC' });
  function date(parent, entry) {
    const instant = new Date(entry.date + 'T00:00:00Z');
    if (!Number.isFinite(instant.getTime())) return; // Incomplete Studio input.
    const time = append(parent, 'time', format.format(instant));
    time.setAttribute('datetime', entry.date);
  }
  if (post) {
    const article = append(main, 'article');
    date(article, post);
    append(article, 'h1', post.title);
    append(article, 'p', post.body);
    link(article, index, (dom.documentElement.dir === 'rtl' ? '→ ' : '← ') + title);
    dom.querySelector('meta[name="description"]').content = post.body.slice(0, 160);
  } else {
    append(main, 'h1', title);
    const list = append(main, 'ol');
    for (const entry of posts) {
      const row = link(append(list, 'li'), home + '&post=' + encodeURIComponent(entry.slug));
      date(row, entry);
      const summary = append(row, 'div');
      append(summary, 'h2', entry.title);
      const excerpt = entry.body.trim().replace(/\s+/g, ' ');
      append(summary, 'p', excerpt.length > 135 ? excerpt.slice(0, 134) + '…' : excerpt);
    }
  }
  return dom;
}
