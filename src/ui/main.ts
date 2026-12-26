import { get, label } from './dom.ts';
import { preferences } from './settings.ts';

function mountDialogs() {
  const dialogs = document.querySelectorAll('dialog');
  for (const dialog of dialogs) {
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
    for (const link of dialog.querySelectorAll('a[href^="#"]')) {
      link.addEventListener('click', () => dialog.close());
    }
  }
  for (const trigger of document.querySelectorAll<HTMLElement>('[data-dialog]')) {
    trigger.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const dialog = get<HTMLDialogElement>('#' + trigger.dataset.dialog);
      if (!dialog.showModal) return;
      event.preventDefault();
      dialog.showModal();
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

function updateNavigation() {
  const links = document.querySelectorAll<HTMLAnchorElement>('nav a[href^="#"]');
  const targets = Array.from(
    document.querySelectorAll<HTMLElement>('#experience, #portfolio, #blog, #about, #contact'),
  );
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
        if (!document.execCommand('copy')) return;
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
