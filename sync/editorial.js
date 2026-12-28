// Private, origin-local restore points. Never part of a public snapshot.
const versions = (entry) =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open('profolio-studio-timeline', 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore('history', { autoIncrement: true });
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction('history', entry ? 'readwrite' : 'readonly');
      const store = tx.objectStore('history');
      if (entry) store.add(entry);
      const keys = store.getAllKeys();
      keys.onsuccess = () => {
        if (entry) for (const key of keys.result.slice(0, -12)) store.delete(key);
      };
      const items = entry ? null : store.getAll();
      tx.oncomplete = () => resolve(items?.result.reverse());
      tx.onabort = () => reject(tx.error);
      db.close();
    };
  });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export function changes(a, b, t) {
  const groups = [
    [t('Profile', 'Perfil'), ['name', 'role', 'bio', 'about', 'image']],
    [t('Contact', 'Contato'), ['email', 'contactTitle', 'contactText']],
    [t('Experience', 'Experiência'), ['jobs']],
    [t('Skills', 'Habilidades'), ['skills', 'skillIcons']],
    [t('Projects', 'Projetos'), ['projects']],
    [
      t('Design and sections', 'Design e seções'),
      [
        'library',
        'favicon',
        'uiText',
        'listings',
        'sections',
        'introBlocks',
        'appearance',
        'webAudio',
        'accent',
        'theme',
        'labels',
      ],
    ],
    ['SEO', ['seo']],
  ];
  const byLang = (record, id) => (record?.lang === id ? record : record?.translations?.[id]);
  const result = [];
  const ids = new Set([
    a?.lang,
    ...Object.keys(a?.translations || {}),
    b.lang,
    ...Object.keys(b.translations || {}),
  ]);
  for (const id of ids) {
    if (!id) continue;
    const before = byLang(a, id),
      after = byLang(b, id);
    if (!before || !after) {
      result.push(
        id +
          ' · ' +
          (after ? t('New language', 'Novo idioma') : t('Removed language', 'Idioma removido')),
      );
      continue;
    }
    const labels = groups
      .filter(([, fields]) => fields.some((k) => !same(before[k], after[k])))
      .map(([label]) => label);
    if (
      !same(
        (a.posts || []).filter((p) => p.lang === id),
        (b.posts || []).filter((p) => p.lang === id),
      )
    )
      labels.push('Blog');
    if (labels.length) result.push(id + ' · ' + labels.join(', '));
  }
  return result;
}

export function editorial({
  el,
  act,
  t,
  open,
  sheet,
  dialog,
  normalize,
  publicContent,
  getData,
  compareVersion,
  currentPage,
  restore,
  change,
  studioRequest,
  languages,
  siteOrigin,
}) {
  const message = t(
    'Browser storage unavailable. Download a JSON backup.',
    'Armazenamento indisponível. Baixe um backup JSON.',
  );
  let timer;
  const checkpoint = (data, label) => versions({ at: Date.now(), label, data: normalize(data) });
  function auto(data) {
    clearTimeout(timer);
    timer = setTimeout(() => checkpoint(data, t('Autosave', 'Automático')).catch(() => {}), 30000);
  }
  const details = (parent, title) => {
    const box = el('details', parent);
    box.className = 'review-part';
    el('summary', box, title);
    return box;
  };
  async function history() {
    open(t('Version history', 'Histórico de versões'));
    const box = el('div', sheet);
    el(
      'p',
      box,
      t(
        'Last 12 copies in this browser. Restoring updates the private draft only.',
        'Últimas 12 cópias neste navegador. Restaurar altera apenas o rascunho privado.',
      ),
    );
    const save = act(
      box,
      t('Save version now', 'Salvar versão agora'),
      async () => {
        save.disabled = true;
        try {
          await checkpoint(getData(), t('Manual', 'Manual'));
          await history();
        } catch {
          el('p', box, message);
          save.disabled = false;
        }
      },
      'main',
    );
    try {
      const list = await versions();
      if (!list.length) el('p', box, t('No saved versions yet.', 'Ainda não há versões salvas.'));
      for (const v of list) {
        const row = details(
          box,
          new Date(v.at).toLocaleString(document.documentElement.lang) + ' · ' + v.label,
        );
        el('p', row, v.data.name + ' · ' + v.data.role);
        if (compareVersion)
          act(row, t('Compare visually', 'Comparar visualmente'), () =>
            compareVersion(v.data, getData()),
          );
        const diff = changes(v.data, getData(), t);
        el('p', row, diff.join(' / ') || t('Same content', 'Conteúdo idêntico'));
        act(
          row,
          t('Restore draft', 'Restaurar rascunho'),
          async (e) => {
            if (
              !confirm(
                t(
                  'Replace this draft? A copy will be kept.',
                  'Substituir o rascunho? Uma cópia será guardada.',
                ),
              )
            )
              return;
            const old = getData();
            e.currentTarget.disabled = true;
            try {
              await checkpoint(old, t('Before restore', 'Antes de restaurar'));
              if (!row.isConnected || !dialog.open || getData() !== old) return;
              restore(normalize(v.data));
            } catch {
              el('p', row, message);
            }
          },
          'outline',
        );
      }
    } catch {
      el('p', box, message);
    }
  }
  function seo() {
    const base = getData();
    const views = [base, ...Object.values(base.translations || {})];
    const edits = new Map(
      views.map((view) => [
        view.lang,
        { title: view.seo?.title || '', description: view.seo?.description || '' },
      ]),
    );
    let page = currentPage();
    open('SEO · ' + t('Search and sharing', 'Busca e compartilhamento'));
    const box = el('div', sheet);
    box.className = 'seo-form';
    const picker = el('select', el('label', box, t('Page language', 'Idioma da página')));
    for (const view of views)
      picker.add(new Option(languages[view.lang] + ' · ' + view.lang, view.lang));
    picker.value = page.lang;
    const title = el('input', el('label', box, t('Page title', 'Título da página')));
    const description = el('textarea', el('label', box, t('Description', 'Descrição')));
    title.maxLength = 120;
    description.maxLength = 320;
    const card = el('section', box);
    card.className = 'social-preview';
    const caption = el('small', card);
    caption.dir = 'ltr';
    const heading = el('strong', card),
      info = el('p', card),
      check = el('small', box);
    const notices = el('p', box);
    notices.setAttribute('role', 'status');
    function render() {
      const entry = edits.get(page.lang);
      entry.title = title.value;
      entry.description = description.value;
      heading.textContent = entry.title.trim() || title.placeholder;
      info.textContent = entry.description.trim() || description.placeholder;
      const a = Array.from(heading.textContent).length,
        b = Array.from(info.textContent).length;
      check.textContent =
        a + ' / 60 · ' + b + ' / 160 ' + t('suggested characters', 'caracteres sugeridos');
      const messages = [];
      if (!a || !b) messages.push(t('Missing title or description.', 'Falta título ou descrição.'));
      if (a > 60 || b > 160)
        messages.push(
          t('Search results may shorten this text.', 'O texto pode aparecer cortado na busca.'),
        );
      const repeated = views.filter(
        (v) =>
          v !== page &&
          ['title', 'description'].some(
            (k) => entry[k].trim() && entry[k].trim() === edits.get(v.lang)[k].trim(),
          ),
      );
      if (repeated.length)
        messages.push(
          t('Check identical text in ', 'Confira o texto idêntico em ') +
            repeated.map((v) => languages[v.lang]).join(', ') +
            '.',
        );
      notices.textContent = messages.join(' ');
      notices.hidden = !messages.length;
    }
    function load() {
      page = views.find((v) => v.lang === picker.value);
      for (const node of [card, title, description]) {
        node.lang = page.lang;
        node.dir = ['ar', 'fa', 'he'].includes(page.lang) ? 'rtl' : 'ltr';
      }
      title.placeholder = [page.name, page.role].filter(Boolean).join(' — ');
      description.placeholder = Array.from(page.bio.replace(/\s+/gu, ' ').trim())
        .slice(0, 320)
        .join('');
      title.value = edits.get(page.lang).title;
      description.value = edits.get(page.lang).description;
      caption.textContent = new URL('/' + page.lang + '/', siteOrigin).href;
      render();
    }
    picker.onchange = load;
    title.oninput = description.oninput = render;
    load();
    el(
      'p',
      box,
      t(
        'Leave fields blank to use the profile. Publishing updates HTML, search metadata and the sitemap automatically.',
        'Campos em branco usam o perfil. Ao publicar, o HTML, os metadados e o sitemap são atualizados automaticamente.',
      ),
    );
    act(
      box,
      t('Apply', 'Aplicar'),
      () => {
        dialog.close();
        change(() => {
          for (const view of views) {
            const entry = edits.get(view.lang);
            const title = entry.title.trim(),
              description = entry.description.trim();
            if (!title && !description) delete view.seo;
            else view.seo = { title, description };
          }
        });
      },
      'main',
    );
  }
  function translations() {
    const base = getData(),
      views = base.translations || {};
    open(t('Compare translations', 'Comparar traduções'));
    const picker = el('select', sheet);
    picker.setAttribute('aria-label', t('Target language', 'Idioma de destino'));
    for (const id of Object.keys(views)) picker.add(new Option(languages[id], id));
    if (views[currentPage().lang]) picker.value = currentPage().lang;
    const form = el('div', sheet);
    function display() {
      form.replaceChildren();
      const id = picker.value,
        target = views[id];
      const values = (page) => ({
        ...page,
        seoTitle: page.seo?.title,
        seoDescription: page.seo?.description,
      });
      const original = values(base),
        translated = values(target);
      const fields = [
        ['role', t('Role', 'Cargo'), 160],
        ['seoTitle', t('SEO title', 'Título SEO'), 120],
        ['seoDescription', t('SEO description', 'Descrição SEO'), 320],
        ['bio', t('Introduction', 'Apresentação'), 1200],
        ['about', t('About', 'Sobre'), 2500],
        ['contactTitle', t('Contact heading', 'Título do contato'), 180],
        ['contactText', t('Contact text', 'Texto do contato'), 800],
      ];
      const pairs = [];
      const status = el('p', form);
      status.setAttribute('role', 'status');
      const translate = act(
        form,
        t('Translate on device', 'Traduzir no dispositivo'),
        async () => {
          translate.disabled = true;
          let translator;
          try {
            status.textContent = t('Preparing translation…', 'Preparando tradução…');
            translator = await globalThis.Translator.create({
              sourceLanguage: base.lang,
              targetLanguage: id,
            });
            let oversized = 0;
            for (const [k, input] of pairs) {
              if (!translate.isConnected || !dialog.open) return;
              if (!input.closest('section').querySelector('input').checked || !original[k])
                continue;
              const previous = input.value;
              const result = await translator.translate(original[k]);
              if (result.length > input.maxLength) {
                oversized++;
                continue;
              }
              if (
                previous === input.value &&
                input.closest('section').querySelector('input').checked
              )
                input.value = result;
            }
            status.textContent = oversized
              ? t(
                  'Some translations exceeded the character limit. Review those fields manually.',
                  'Algumas traduções excederam o limite. Revise esses campos manualmente.',
                )
              : t('Review before applying.', 'Revise antes de aplicar.');
          } catch {
            status.textContent = t(
              'Translation unavailable. Edit the text below.',
              'Tradução indisponível. Edite o texto abaixo.',
            );
          } finally {
            translator?.destroy?.();
            translate.disabled = false;
          }
        },
        'outline',
      );
      if (!globalThis.Translator) {
        translate.hidden = true;
        status.textContent = t(
          'Manual mode. This browser has no built-in translator.',
          'Modo manual. Este navegador não oferece tradutor integrado.',
        );
      }
      const markers = {};
      for (const [key, label, limit] of fields) {
        if (typeof original[key] !== 'string' || (key.startsWith('seo') && !original[key].trim()))
          continue;
        const row = el('section', form);
        const checkbox = el('input', el('label', row, label));
        checkbox.type = 'checkbox';
        checkbox.checked = original[key] === translated[key] || !translated[key];
        const marker = 'studio-source-' + base.lang + '-' + id + '-' + key;
        markers[key] = marker;
        let old;
        try {
          old = localStorage.getItem(marker);
        } catch {}
        if (old && old !== original[key])
          el('small', row, t('Source changed', 'Original alterado'));
        const line = el('div', row);
        line.className = 'language-pair';
        const left = el('p', line, original[key]);
        left.lang = base.lang;
        left.dir = 'auto';
        const edit = el('textarea', line);
        edit.maxLength = limit;
        edit.value = translated[key] || '';
        edit.lang = id;
        edit.dir = 'auto';
        edit.setAttribute('aria-label', label + ' · ' + languages[id]);
        pairs.push([key, edit]);
      }
      const sync = el(
        'input',
        el(
          'label',
          form,
          t('Also copy name, email and skills', 'Copiar também nome, e-mail e habilidades'),
        ),
      );
      sync.type = 'checkbox';
      act(
        form,
        t('Apply selected fields', 'Aplicar campos marcados'),
        () => {
          dialog.close();
          change(() => {
            for (const [k, input] of pairs)
              if (input.closest('section').querySelector('input').checked) {
                if (k === 'seoTitle' || k === 'seoDescription') {
                  target.seo ??= { title: '', description: '' };
                  target.seo[k === 'seoTitle' ? 'title' : 'description'] = input.value.trim();
                } else target[k] = input.value;
                try {
                  localStorage.setItem(markers[k], original[k]);
                } catch {}
              }
            if (sync.checked) {
              target.name = base.name;
              target.email = base.email;
              target.skills = [...base.skills];
              if (base.skillIcons) target.skillIcons = [...base.skillIcons];
              else delete target.skillIcons;
            }
          });
        },
        'main',
      );
      for (const [, input] of pairs)
        input.oninput = () => {
          input.closest('section').querySelector('input').checked = true;
        };
    }
    picker.onchange = display;
    display();
  }
  function review(documentData) {
    const page = publicContent(documentData);
    const box = details(
      sheet,
      t('Review changes and publish one item', 'Revisar alterações e publicar um item'),
    );
    const summary = el('p', box, t('Checking live version…', 'Conferindo versão publicada…'));
    let select;
    const options = [];
    const report = details(sheet, t('Pre-publish checklist', 'Checklist de publicação'));
    const issues = [];
    for (const view of [page, ...Object.values(page.translations || {})]) {
      if (!(view.seo?.title || view.name).trim() || !(view.seo?.description || view.bio).trim())
        issues.push(
          view.lang + ' · ' + t('Missing title or description', 'Falta título ou descrição'),
        );
      for (const entry of view.projects) {
        if (
          (entry.id || entry.page) &&
          !(entry.seo?.description?.trim() || entry.description.trim() || entry.body?.trim())
        )
          issues.push(
            view.lang +
              ' · ' +
              entry.title +
              ' · ' +
              t('Add a project description', 'Adicione uma descrição ao projeto'),
          );
        if (!entry.title.trim() || (!entry.url && !entry.id && !entry.page))
          issues.push(
            view.lang +
              ' · ' +
              (entry.title || t('Untitled project', 'Projeto sem título')) +
              ' · ' +
              t('Check title and destination', 'Verifique título e destino'),
          );
      }
    }
    el(
      'p',
      report,
      issues.join(' / ') ||
        t(
          'Titles, descriptions and project destinations filled in.',
          'Títulos, descrições e destinos dos projetos preenchidos.',
        ),
    );
    el(
      'p',
      report,
      t(
        'External links are validated by format only.',
        'Links externos são verificados pelo formato.',
      ),
    );
    studioRequest('live', null)
      .then((live) => {
        if (!box.isConnected) return;
        if (!live.data || !live.etag) {
          summary.textContent = t(
            'Publish the complete site first.',
            'Primeiro publique o site completo.',
          );
          return;
        }
        if (compareVersion)
          act(box, t('Compare visually', 'Comparar visualmente'), () =>
            compareVersion(live.data, page),
          );
        const diff = changes(live.data, page, t);
        summary.textContent =
          diff.join(' / ') || t('Matches the live version.', 'Igual à versão publicada.');
        const selector = el('label', box, t('Publication scope', 'O que publicar'));
        select = el('select', selector);
        select.add(new Option(t('Entire site', 'Site completo'), ''));
        for (const view of [page, ...Object.values(page.translations || {})]) {
          const old =
            view.lang === live.data.lang ? live.data : live.data.translations?.[view.lang];
          if (!old) continue;
          function add(kind, key, item) {
            if (!key || !item.title.trim()) return;
            options.push({ etag: live.etag, kind, key, lang: view.lang });
            select.add(
              new Option(
                view.lang +
                  ' · ' +
                  (kind === 'experience'
                    ? t('Experience', 'Experiência')
                    : kind === 'post'
                      ? 'Blog'
                      : t('Project', 'Projeto')) +
                  ' · ' +
                  item.title,
                String(options.length),
              ),
            );
          }
          for (const entry of view.projects)
            add('project', entry.id || entry.page || entry.url, entry);
          if (old.jobs && !old.sections?.some((s) => s.id === 'experience' && s.hidden))
            for (const job of view.jobs || [])
              add('experience', job.id, {
                title: [job.company, job.title].filter(Boolean).join(' — '),
              });
          for (const post of page.posts || [])
            if (post.lang === view.lang)
              add('post', (post.page ? 'page/' : 'post/') + post.slug, post);
        }
        const note = el('p', box);
        select.onchange = () =>
          (note.textContent = select.value
            ? t(
                'Only this item will be updated. Other changes stay private.',
                'Só este item será atualizado. As demais alterações ficam privadas.',
              )
            : '');
      })
      .catch(() => {
        summary.textContent = t(
          'Cannot compare now. Only full publication is available.',
          'Comparação indisponível. Apenas publicação completa disponível.',
        );
      });
    return () => (select?.value ? options[Number(select.value) - 1] : undefined);
  }
  return { history, auto, seo, translations, review, checkpoint };
}
