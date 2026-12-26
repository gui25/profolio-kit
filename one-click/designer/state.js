// Only one local draft per origin. No account, network calls or credentials.
export const themes = Object.freeze([
  'signature',
  'monograph',
  'obsidian',
  'canvas',
  'structure',
  'console',
  'prism',
  'essence',
]);

const copy = {
  en: ['English', 'Projects', 'Contact', 'Skills'],
  'pt-BR': ['Português', 'Projetos', 'Contato', 'Habilidades'],
  es: ['Español', 'Proyectos', 'Contacto', 'Habilidades'],
  fr: ['Français', 'Projets', 'Contact', 'Compétences'],
  de: ['Deutsch', 'Projekte', 'Kontakt', 'Fähigkeiten'],
  it: ['Italiano', 'Progetti', 'Contatti', 'Competenze'],
  nl: ['Nederlands', 'Projecten', 'Contact', 'Vaardigheden'],
  sv: ['Svenska', 'Projekt', 'Kontakt', 'Färdigheter'],
  da: ['Dansk', 'Projekter', 'Kontakt', 'Færdigheder'],
  fi: ['Suomi', 'Projektit', 'Yhteystiedot', 'Taidot'],
  nb: ['Norsk bokmål', 'Prosjekter', 'Kontakt', 'Ferdigheter'],
  pl: ['Polski', 'Projekty', 'Kontakt', 'Umiejętności'],
  cs: ['Čeština', 'Projekty', 'Kontakt', 'Dovednosti'],
  ro: ['Română', 'Proiecte', 'Contact', 'Abilități'],
  uk: ['Українська', 'Проєкти', 'Контакти', 'Навички'],
  ru: ['Русский', 'Проекты', 'Контакты', 'Навыки'],
  tr: ['Türkçe', 'Projeler', 'İletişim', 'Beceriler'],
  ar: ['العربية', 'المشاريع', 'التواصل', 'المهارات'],
  fa: ['فارسی', 'پروژه‌ها', 'تماس', 'مهارت‌ها'],
  he: ['עברית', 'פרויקטים', 'יצירת קשר', 'כישורים'],
  hi: ['हिन्दी', 'परियोजनाएँ', 'संपर्क', 'कौशल'],
  bn: ['বাংলা', 'প্রকল্প', 'যোগাযোগ', 'দক্ষতা'],
  'zh-CN': ['简体中文', '项目', '联系', '技能'],
  'zh-TW': ['繁體中文', '專案', '聯絡', '技能'],
  ja: ['日本語', 'プロジェクト', 'お問い合わせ', 'スキル'],
  ko: ['한국어', '프로젝트', '연락처', '기술'],
  id: ['Bahasa Indonesia', 'Proyek', 'Kontak', 'Keahlian'],
  ms: ['Bahasa Melayu', 'Projek', 'Hubungi', 'Kemahiran'],
  th: ['ไทย', 'ผลงาน', 'ติดต่อ', 'ทักษะ'],
  vi: ['Tiếng Việt', 'Dự án', 'Liên hệ', 'Kỹ năng'],
};
export const languages = Object.freeze(
  Object.fromEntries(Object.entries(copy).map(([key, [name]]) => [key, name])),
);

export function labels(lang) {
  const [, projects, contact, skills] = Object.hasOwn(copy, lang) ? copy[lang] : copy.en;
  return { projects, contact, skills };
}

export function defaults() {
  return {
    name: 'Profolio Kit',
    role: 'A multilingual portfolio studio',
    bio: 'Build a portfolio in your browser. Choose a layout, edit your projects and take your work with you.',
    email: '',
    lang: 'en',
    theme: 'signature',
    hero: 'auto',
    grid: 'auto',
    motion: true,
    skillsFirst: false,
    accent: '#ff743d',
    image: '',
    projects: [
      [
        'Visual Studio',
        'Edit your introduction and arrange your work in a live preview.',
        'studio',
      ],
      ['Theme Lab', 'Experiment with color, contrast and typography.', 'themes'],
      ['30 languages', 'Explore localized content and right-to-left layouts.', 'i18n'],
    ].map(([title, description, page]) => ({
      title,
      description,
      url: 'https://profolio-kit.vercel.app/en/portfolio/' + page + '/',
      image: '',
    })),
    skills: ['TypeScript', 'Preact', 'MDX', 'HTML', 'CSS'],
    labels: labels('en'),
  };
}

const MiB = 1024 * 1024;
const imageLimit = 2 * MiB;
const totalLimit = 12 * MiB;

function assert(condition, message) {
  if (!condition) throw new TypeError(message);
}

function record(value, keys) {
  assert(
    value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      Object.keys(value).every((key) => keys.includes(key)),
    'Invalid portfolio format.',
  );
}

function text(value, max, field) {
  assert(
    typeof value === 'string' &&
      value.length <= max &&
      !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value),
    'Check ' + field + ' (maximum ' + max + ' characters).',
  );
  return value;
}

export function validEmail(email) {
  return !email || /^[^\s@<>?&#%:"/\\]+@[^\s@<>?&#%:"/\\]+\.[^\s@<>?&#%:"/\\]+$/.test(email);
}

function projectURL(value) {
  if (value === '') return '';
  const url = text(value, 2048, 'project link');
  const message = 'Use an HTTPS project link without credentials.';
  assert(/^https:\/\/[^/]/i.test(url) && !/[\s\\]/.test(url), message);
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new TypeError(message);
  }
  assert(
    !parsed.username && !parsed.password && parsed.hostname && parsed.href.length <= 2048,
    message,
  );
  return parsed.href;
}

function matchesImage(type, header) {
  if (type === 'image/jpeg') return header.startsWith('\xff\xd8\xff');
  if (type === 'image/png')
    return header.startsWith('\x89PNG\r\n\x1a\n') && header.slice(12, 16) === 'IHDR';
  return type === 'image/webp' && header.startsWith('RIFF') && header.slice(8, 15) === 'WEBPVP8';
}

function checkImage(value) {
  if (value === undefined || value === '') return '';
  const message = 'Use a JPEG, PNG or WebP image up to 2 MiB.';
  assert(typeof value === 'string' && value.length <= 32 + Math.ceil(imageLimit / 3) * 4, message);
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([a-zA-Z0-9+/]+={0,2})$/.exec(value);
  assert(match && match[2].length % 4 === 0, message);
  const encoded = match[2];
  const bytes =
    (encoded.length * 3) / 4 - (encoded.endsWith('==') ? 2 : encoded.endsWith('=') ? 1 : 0);
  assert(
    bytes >= 24 && bytes <= imageLimit && matchesImage(match[1], atob(encoded.slice(0, 32))),
    message,
  );
  return value;
}

// A document owns its attachments. Only named WebP/JPEG/PNG files used by its body survive.
function documentFields(item, budget) {
  const result = {};
  if (item.body !== undefined) result.body = text(item.body, item.mdx ? 240000 : 30000, 'body');
  if (item.mdx !== undefined) {
    assert(item.mdx === true && typeof result.body === 'string', 'Invalid document.');
    result.mdx = true;
  }
  if (item.blockPreviews !== undefined) {
    assert(
      item.blockPreviews === true && item.mdx === true && !!item.page,
      'Invalid preview version.',
    );
    result.blockPreviews = true;
  }
  if (item.page !== undefined) {
    assert(
      typeof item.page === 'string' &&
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.page) &&
        item.page.length <= 90,
      'Invalid page.',
    );
    result.page = item.page;
  }
  if (item.media !== undefined) {
    assert(
      item.mdx && item.media && typeof item.media === 'object' && !Array.isArray(item.media),
      'Invalid attachments.',
    );
    const media = {};
    for (const [key, value] of Object.entries(item.media)) {
      assert(/^\/media\/studio-[a-f0-9-]{36}\.webp$/.test(key), 'Invalid attachment.');
      if (!result.body.includes('](' + key + ')')) continue;
      media[key] = checkImage(value);
      budget.size += media[key].length;
      assert(budget.size <= totalLimit, 'Keep encoded images under 12 MiB in total.');
    }
    if (Object.keys(media).length) result.media = media;
  }
  return result;
}

export const audioLimits = {
  caption: 64,
  title: 100,
  address: 38,
  artist: 36,
  track1: 32,
  track2: 32,
  track3: 32,
};
export const audioPositions = ['home', 'experience', 'portfolio', 'blog', 'about', 'contact'];
// A page may move or hide the section. An article owns its position through MDX.
export function validateAudio(value, home = false) {
  record(value, [...Object.keys(audioLimits), ...(home ? ['after', 'hidden'] : [])]);
  const result = {};
  for (const [key, limit] of Object.entries(audioLimits)) {
    if (value[key] !== undefined) result[key] = text(value[key], limit, key);
  }
  if (home && value.after !== undefined) {
    assert(audioPositions.includes(value.after), 'Invalid player position.');
    result.after = value.after;
  }
  if (home && value.hidden !== undefined) {
    assert(typeof value.hidden === 'boolean', 'Invalid player visibility.');
    result.hidden = value.hidden;
  }
  return result;
}

// Reconstruct the schema explicitly. Imported text is plain text, never trusted HTML.
function profile(data, budget) {
  record(data, [
    'name',
    'role',
    'bio',
    'email',
    'lang',
    'theme',
    'hero',
    'grid',
    'motion',
    'skillsFirst',
    'accent',
    'image',
    'projects',
    'skills',
    'skillIcons',
    'webAudio',
    'labels',
    'jobs',
    'about',
    'contactTitle',
    'contactText',
  ]);
  const { lang, theme, accent, labels: headings, projects, skills } = data;
  assert(typeof lang === 'string' && Object.hasOwn(languages, lang), 'Unknown language.');
  assert(themes.includes(theme), 'Unknown theme.');
  const { hero = 'auto', grid = 'auto', motion = true, skillsFirst = false } = data;
  assert(
    ['auto', 'split', 'reverse', 'center', 'banner', 'text', 'poster'].includes(hero),
    'Unknown hero layout.',
  );
  assert(
    ['auto', 'cards', 'list', 'mosaic', 'stack', 'compact', 'gallery'].includes(grid),
    'Unknown project layout.',
  );
  assert(
    typeof motion === 'boolean' && typeof skillsFirst === 'boolean',
    'Invalid layout preferences.',
  );
  assert(
    typeof accent === 'string' && /^#[0-9a-fA-F]{6}$/.test(accent),
    'Use a six-digit hex color.',
  );
  record(headings, ['projects', 'contact', 'skills']);
  const email = text(data.email === undefined ? '' : data.email, 254, 'email');
  assert(validEmail(email), 'Check the email address.');
  assert(Array.isArray(projects) && projects.length <= 12, 'Use up to 12 projects.');
  assert(Array.isArray(skills) && skills.length <= 32, 'Use up to 32 skills.');

  if (data.skillIcons !== undefined) {
    assert(
      Array.isArray(data.skillIcons) &&
        data.skillIcons.length === skills.length &&
        data.skillIcons.every(
          (id) => typeof id === 'string' && (/^[a-z0-9-]{0,60}$/.test(id) || !!image(id)),
        ),
      'Invalid skill icons.',
    );
  }
  const ids = new Set();
  function projectID(id) {
    assert(
      typeof id === 'string' && /^[a-f0-9-]{36}$/.test(id) && !ids.has(id),
      'Invalid project ID.',
    );
    ids.add(id);
    return id;
  }
  function image(value) {
    const result = checkImage(value);
    budget.size += result.length;
    assert(budget.size <= totalLimit, 'Keep encoded images under 12 MiB in total.');
    return result;
  }
  let sections = {};
  if (data.jobs !== undefined) {
    assert(Array.isArray(data.jobs) && data.jobs.length <= 36, 'Invalid experience');
    sections = {
      about: text(data.about, 2500, 'about'),
      contactTitle: text(data.contactTitle, 180, 'contact title'),
      contactText: text(data.contactText, 800, 'contact text'),
      jobs: data.jobs.map((job) => {
        record(job, ['title', 'company', 'description', 'icon', 'source']);
        assert(
          job.source == null ||
            (Number.isInteger(job.source) && job.source >= 0 && job.source < 36),
          'Invalid experience source.',
        );
        return {
          ...(job.source !== undefined ? { source: job.source } : {}),
          ...(job.icon !== undefined ? { icon: image(job.icon) } : {}),
          company: text(job.company, 120, 'company'),
          title: text(job.title, 120, 'title'),
          description: text(job.description, 1200, 'description'),
        };
      }),
    };
  }
  return {
    ...sections,
    ...(data.webAudio !== undefined ? { webAudio: validateAudio(data.webAudio, true) } : {}),
    name: text(data.name, 100, 'name'),
    role: text(data.role, 160, 'role'),
    bio: text(data.bio, 1200, 'bio'),
    email,
    lang,
    theme,
    hero,
    grid,
    motion,
    skillsFirst,
    accent,
    image: image(data.image),
    projects: Array.from(projects, (project) => {
      record(project, [
        'title',
        'description',
        'url',
        'image',
        'body',
        'mdx',
        'blockPreviews',
        'media',
        'page',
        'id',
      ]);
      return {
        ...documentFields(project, budget),
        ...(project.id !== undefined ? { id: projectID(project.id) } : {}),
        title: text(project.title, 140, 'project title'),
        description: text(project.description, 600, 'project description'),
        url: projectURL(project.url),
        image: image(project.image),
      };
    }),
    ...(data.skillIcons ? { skillIcons: [...data.skillIcons] } : {}),
    skills: Array.from(skills, (skill) => text(skill, 60, 'skill')),
    labels: {
      projects: text(headings.projects, 80, 'projects label'),
      contact: text(headings.contact, 80, 'contact label'),
      skills: text(headings.skills, 80, 'skills label'),
    },
  };
}

export function normalize(data) {
  assert(data && typeof data === 'object' && !Array.isArray(data), 'Invalid portfolio format.');
  const { translations, posts, ...primary } = data;
  const budget = { size: 0 };
  const page = profile(primary, budget);
  if (translations !== undefined) {
    record(translations, Object.keys(languages));
    page.translations = {};
    for (const lang of Object.keys(translations).sort()) {
      assert(
        lang !== page.lang && translations[lang]?.lang === lang,
        'Invalid translation language.',
      );
      page.translations[lang] = profile(translations[lang], budget);
    }
  }
  if (posts !== undefined) {
    assert(Array.isArray(posts) && posts.length <= 100, 'Use up to 100 posts.');
    const seen = new Set();
    page.posts = Array.from(posts, (post) => {
      record(post, [
        'lang',
        'slug',
        'title',
        'body',
        'date',
        'draft',
        'mdx',
        'blockPreviews',
        'media',
        'page',
        'description',
      ]);
      const { lang, slug, date, draft } = post;
      assert(
        typeof lang === 'string' &&
          (lang === page.lang || Object.hasOwn(page.translations ?? {}, lang)),
        'Add the post language first.',
      );
      assert(
        typeof slug === 'string' &&
          slug.length <= (post.page ? 90 : 80) &&
          /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug),
        'Invalid post slug.',
      );
      const key = lang + (post.page ? '/page/' : '/post/') + slug;
      assert(!seen.has(key), 'Duplicate post slug in this language.');
      seen.add(key);
      assert(
        typeof date === 'string' &&
          /^\d{4}-\d{2}-\d{2}$/.test(date) &&
          Number.isFinite(Date.parse(date)) &&
          new Date(date).toISOString().slice(0, 10) === date,
        'Invalid post date.',
      );
      assert(typeof draft === 'boolean', 'Set an explicit post status.');
      const title = text(post.title, 140, 'post title');
      const doc = documentFields(post, budget);
      const { body } = doc;
      assert(typeof body === 'string' && (!doc.page || doc.page === slug), 'Invalid article.');
      if (post.description !== undefined)
        doc.description = text(post.description, 600, 'description');
      assert(draft || (title.trim() && body.trim()), 'Published posts require a title and body.');
      return { lang, slug, title, body, date, draft, ...doc };
    });
  }
  return page;
}

// The private workspace and public snapshot are different objects. Filter every locale.
export function publicContent(data) {
  const page = normalize(data);
  for (const view of [page, ...Object.values(page.translations ?? {})]) {
    if (view.webAudio?.hidden) view.webAudio = { hidden: true };
    if (view.hero === 'text') view.image = '';
    if (view.grid === 'compact') for (const project of view.projects) project.image = '';
  }
  if (page.posts) page.posts = page.posts.filter((post) => post.draft === false);
  return page;
}

// Keep the revision outside exported content. IndexedDB serializes write transactions
// on the same store, so checking and replacing the revision cannot race another tab.
let seenRevision;
let savedBase = null;
export function lastBase() {
  return savedBase;
}
function draft(value, base) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('profolio-kit-designer', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('drafts');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      try {
        const transaction = db.transaction('drafts', value ? 'readwrite' : 'readonly');
        const store = transaction.objectStore('drafts');
        const revision = store.get('revision');
        const previousBase = value ? null : store.get('publishedBase');
        const current = value ? null : store.get('current');
        let nextRevision;
        let conflict;
        if (value) {
          nextRevision = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
          revision.onsuccess = () => {
            if (revision.result !== seenRevision) {
              conflict = new Error(
                'Another tab changed the draft. Download your backup before reloading.',
              );
              conflict.name = 'DraftConflictError';
              transaction.abort();
              return;
            }
            store.put(value, 'current');
            store.put(base, 'publishedBase');
            store.put(nextRevision, 'revision');
          };
        }
        transaction.oncomplete = () => {
          savedBase = value ? base : (previousBase.result ?? null);
          seenRevision = value ? nextRevision : revision.result;
          resolve(current?.result);
        };
        transaction.onabort = () =>
          reject(conflict || transaction.error || new Error('Local storage unavailable.'));
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}

export async function save(data, base = null) {
  await draft(normalize(data), base);
}

export async function load() {
  const data = await draft();
  return data === undefined ? null : normalize(data);
}

export async function readImage(file, maxSide = 1600) {
  const message = 'Choose a JPEG, PNG or WebP file up to 12 MiB.';
  assert(file instanceof Blob && file.size > 0 && file.size <= totalLimit, message);
  const header = new Uint8Array(await file.slice(0, 24).arrayBuffer());
  assert(matchesImage(file.type, String.fromCharCode(...header)), message);
  const bitmap = await createImageBitmap(file);
  try {
    assert(bitmap.width * bitmap.height <= 40000000, 'Choose an image up to 40 megapixels.');
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    assert(ctx, 'Image processing is unavailable in this browser.');
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const result = canvas.toDataURL('image/webp', 0.84);
    // Icons are embedded data URLs and can use the canvas PNG fallback.
    assert(
      maxSide === 192 || result.startsWith('data:image/webp;'),
      'This browser cannot export WebP images.',
    );
    return checkImage(result);
  } finally {
    bitmap.close();
  }
}
