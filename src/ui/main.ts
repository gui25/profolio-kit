import { get, label } from './dom.ts';
import { preferences } from './settings.ts';
import { localeSearch, matchingLocale } from './language.ts';

function languageFilter(dialog: HTMLDialogElement) {
  const control = dialog.querySelector<HTMLElement>('.language-search');
  if (!control) return;
  const query = get<HTMLInputElement>('input', control);
  const output = get<HTMLOutputElement>('output', control);
  const links = Array.from(dialog.querySelectorAll('a'));
  const locale = document.documentElement.lang;
  const digits = new Intl.NumberFormat(locale);
  const lookup = localeSearch(locale);
  const options = links.map((link) => {
    const name = get('bdi', link);
    const { localName, matches } = lookup(link.lang, name.textContent || '');
    const label = document.createElement('span');
    name.replaceWith(label);
    label.append(name);
    const hint = document.createElement('small');
    hint.lang = locale;
    hint.dir = 'auto';
    hint.textContent = localName;
    label.append(hint);
    return { link, matches };
  });
  function update() {
    let count = 0;
    for (const { link, matches } of options) {
      link.hidden = !matches(query.value);
      if (!link.hidden) count++;
    }
    output.value = count
      ? digits.format(count) + ' / ' + digits.format(links.length)
      : output.dataset.empty!;
    dialog.scrollTop = 0;
  }
  query.addEventListener('input', update);
  query.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    const available = links.filter((link) => !link.hidden);
    if (['ArrowDown', 'ArrowUp'].includes(event.key) && available.length) {
      event.preventDefault();
      available[event.key === 'ArrowDown' ? 0 : available.length - 1].focus();
    }
    if (event.key === 'Enter') {
      const match = matchingLocale(
        available.map((link) => link.lang),
        query.value,
      );
      if (match) {
        event.preventDefault();
        available.find((link) => link.lang === match)?.click();
      }
    }
  });
  dialog.addEventListener('keydown', (event) => {
    if (
      event.isComposing ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      !(event.target instanceof HTMLAnchorElement)
    )
      return;
    const available = links.filter((link) => !link.hidden);
    const index = available.indexOf(event.target);
    if (index < 0) return;
    let next: HTMLElement;
    switch (event.key) {
      case 'ArrowDown':
        next = available[index + 1] ?? query;
        break;
      case 'ArrowUp':
        next = available[index - 1] ?? query;
        break;
      case 'Home':
        next = available[0];
        break;
      case 'End':
        next = available[available.length - 1];
        break;
      default:
        return;
    }
    event.preventDefault();
    next.focus();
  });
  dialog.addEventListener('close', () => {
    query.value = '';
    update();
  });
  control.hidden = false;
  update();
}

function mountDialogs() {
  const dialogs = document.querySelectorAll('dialog');
  for (const dialog of dialogs) {
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
    for (const link of dialog.querySelectorAll('a[href^="#"],nav a')) {
      link.addEventListener('click', (event) => {
        if (
          event instanceof MouseEvent &&
          (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
        )
          return;
        dialog.close();
      });
    }
  }
  for (const trigger of document.querySelectorAll<HTMLElement>('[data-dialog]')) {
    trigger.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const dialog = document.getElementById(trigger.dataset.dialog!);
      if (!(dialog instanceof HTMLDialogElement) || !dialog.showModal) return;
      event.preventDefault();
      if (dialog.id === 'languages' && dialog.querySelector('.language-search[hidden]'))
        languageFilter(dialog);
      dialog.showModal();
      if (dialog.id === 'languages' && matchMedia('(pointer:fine)').matches)
        dialog.querySelector('input')?.focus();
    });
  }
  const switcher = get<HTMLDialogElement>('#languages');
  for (const link of switcher.querySelectorAll('a')) {
    link.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      preferences.save('locale', link.lang);
      const section = document.querySelector<HTMLAnchorElement>('nav a[aria-current]')?.hash;
      if (!document.body.classList.contains('detail-page')) {
        link.hash = section === '#home' ? '' : (section ?? location.hash);
      }
      if (link.lang === document.documentElement.lang) event.preventDefault();
      switcher.close();
    });
  }
}

// Published labels, localization and text scaling can exhaust the header
// well above the mobile breakpoint. Measure the real links after each change.
function fitNavigation() {
  const row = get('.header-inner');
  const nav = get('.wide-nav', row);
  const menu = get<HTMLButtonElement>('.mobile-menu', row);
  const brand = get('.brand', row);
  const utilities = get('.utilities', row);
  function fit() {
    const active = document.activeElement;
    const inside = nav.contains(active);
    row.removeAttribute('data-compact');
    if (nav.offsetWidth) {
      const bounds = row.getBoundingClientRect();
      const links = nav.getBoundingClientRect();
      const collision = [brand, utilities].some((node) => {
        const side = node.getBoundingClientRect();
        return links.left < side.right + 12 && links.right > side.left - 12;
      });
      row.toggleAttribute(
        'data-compact',
        collision ||
          links.top < bounds.top + 3 ||
          links.bottom > bounds.bottom - 3 ||
          nav.scrollWidth > nav.clientWidth + 1 ||
          Array.from(nav.children).some((link) => link.scrollWidth > link.clientWidth + 1),
      );
    }
    if (inside && menu.offsetWidth) menu.focus({ preventScroll: true });
    if (active === menu && !menu.offsetWidth)
      nav
        .querySelector<HTMLAnchorElement>('a[aria-current]:not([hidden]),a:not([hidden])')
        ?.focus({ preventScroll: true });
  }
  const sizing = new ResizeObserver(fit);
  sizing.observe(row);
  sizing.observe(brand);
  new MutationObserver(fit).observe(nav, {
    childList: true,
    characterData: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['hidden'],
  });
  document.fonts.ready.then(fit);
  fit();
}

function updateNavigation() {
  const links = document.querySelectorAll<HTMLAnchorElement>('nav a[href^="#"]');
  // The published snapshot can reorder or hide sections after initial load.
  const sections = () =>
    Array.from(
      document.querySelectorAll<HTMLElement>('#experience, #portfolio, #blog, #about, #contact'),
    );
  let targets = sections();
  let last = '';
  function update() {
    const nearEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 3;
    const visible = targets.filter((section) => !section.hidden);
    const target = visible
      .filter((section) => section.getBoundingClientRect().top <= innerHeight * 0.34)
      .at(-1);
    const current = nearEnd ? (visible.at(-1)?.id ?? 'home') : (target?.id ?? 'home');
    if (current === last) return;
    last = current;
    for (const link of links) {
      if (link.hash === '#' + current) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }
  const main = get('main');
  new MutationObserver((records) => {
    if (
      !records.some(
        (record) => record.target === main || targets.includes(record.target as HTMLElement),
      )
    )
      return;
    targets = sections();
    update();
  }).observe(main, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['hidden'],
  });
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update);
  document.addEventListener('toggle', update, true);
  update();
}

function mountClock() {
  const clock = document.querySelector<HTMLTimeElement>('#local-time');
  if (!clock) return;
  const timeZone = clock.dataset.zone || 'UTC';
  const format = new Intl.DateTimeFormat(document.documentElement.lang, {
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
    timeZoneName: 'short',
  });
  // The datetime attribute always needs Latin digits and 24-hour notation.
  const machine = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  });
  const refresh = () => {
    const now = Date.now();
    clock.dateTime = machine.format(now);
    clock.textContent = format.format(now);
    setTimeout(refresh, 60000 - (Date.now() % 60000) + 50);
  };
  refresh();
}

function mountClipboard() {
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-copy]')) {
    let timer: number;
    const original = button.getAttribute('aria-label')!;
    const live = document.createElement('span');
    live.className = 'sr-only';
    live.role = 'status';
    button.after(live);
    button.addEventListener('click', async () => {
      const text = button.dataset.copy!;
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        // Some embedded browsers deny Clipboard permissions. Leave the address selected for manual copy.
        const selection = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(get('bdi', button.parentElement!));
        selection?.removeAllRanges();
        selection?.addRange(range);
        try {
          if (!document.execCommand?.('copy')) return;
        } catch {
          return;
        }
        selection?.removeAllRanges();
      }
      clearTimeout(timer);
      live.textContent = button.dataset.success!;
      label(button, live.textContent);
      button.classList.add('copied');
      timer = window.setTimeout(() => {
        button.classList.remove('copied');
        label(button, original);
        live.textContent = '';
      }, 2000);
    });
  }
}

function mountTheme() {
  const root = document.documentElement;
  const button = get<HTMLButtonElement>('.theme-button');
  function sync() {
    const day = root.dataset.theme === 'light';
    label(button, day ? button.dataset.dark! : button.dataset.light!);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', getComputedStyle(root).getPropertyValue('--bg').trim());
  }
  sync();
  button.addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
    preferences.save('theme', root.dataset.theme);
    sync();
  });
}

export function mountPage(profile: boolean) {
  mountDialogs();
  fitNavigation();
  mountTheme();
  mountClipboard();
  if (profile) {
    mountClock();
    for (const button of document.querySelectorAll('[data-print]'))
      button.addEventListener('click', () => {
        for (const dialog of document.querySelectorAll('dialog[open]'))
          (dialog as HTMLDialogElement).close();
        window.print();
      });
    updateNavigation();
  }
}
