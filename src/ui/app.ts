import { mountPage } from './main.ts';
import { mountDemo } from '../visual/controller.ts';
import { get } from './dom.ts';

function mountProjects() {
  const group = document.querySelector<HTMLElement>('.project-switch');
  if (!group) return;
  const tabs = Array.from(group.querySelectorAll<HTMLAnchorElement>('[data-slug]'));
  const frames = tabs.map((tab) => get('#' + tab.getAttribute('aria-controls')));
  const selected = new URL(location.href).searchParams.get('project');
  let current = 0;
  function select(index: number, action: boolean) {
    current = (index + tabs.length) % tabs.length;
    for (const [i, tab] of tabs.entries()) {
      tab.tabIndex = i === current ? 0 : -1;
      tab.setAttribute('aria-selected', String(i === current));
      frames[i].hidden = i !== current;
    }
    if (!action) return;
    const url = new URL(location.href);
    url.searchParams.set('project', tabs[current].dataset.slug!);
    url.hash = 'portfolio';
    history.replaceState(history.state, '', url);
    tabs[current].focus({ preventScroll: true });
    tabs[current].scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  group.setAttribute('role', 'tablist');
  const direction = document.documentElement.dir === 'rtl' ? -1 : 1;
  for (const [index, tab] of tabs.entries()) {
    tab.removeAttribute('aria-current');
    tab.setAttribute('role', 'tab');
    frames[index].setAttribute('role', 'tabpanel');
    frames[index].setAttribute('aria-labelledby', tab.id);
    tab.addEventListener('click', (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      select(index, true);
    });
    tab.addEventListener('keydown', (event) => {
      const navigation: Record<string, number> = {
        ArrowRight: current + direction,
        ArrowLeft: current - direction,
        Home: 0,
        End: tabs.length - 1,
        ' ': current,
      };
      if (!Object.hasOwn(navigation, event.key)) return;
      event.preventDefault();
      select(navigation[event.key], true);
    });
  }
  select(
    Math.max(
      0,
      tabs.findIndex((tab) => tab.dataset.slug === selected),
    ),
    false,
  );
}
mountPage(true);
mountProjects();
if (document.querySelector('.demo')) mountDemo();
