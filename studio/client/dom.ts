export { get } from '../../src/ui/dom.ts';
export const glyphs = {
  translate: 'M3 5h12M9 2v3M5 8c1.5 4 4 6 6.5 7.5M13 5c-1 6-5 10-10 12M12 22l5-13 5 13M14 18h6',
  globe: 'M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0M2 12h20M12 2Q3 12 12 22Q21 12 12 2',
  settings:
    'M4 7h4m4 0h8M4 17h8m4 0h4M12 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M16 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  palette:
    'M12 2a10 10 0 1 0 0 20c3 0 3-2 2-4s1-3 3-3h1c6 0 5-13-6-13M7 10h.1M12 6h.1M17 9h.1M7 15h.1',
  moon: 'M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z',
  check: 'm4 12 5 5L20 6',
  undo: 'm9 4-6 6 6 6M3 10h11a6 6 0 0 1 0 12',
  redo: 'm15 4 6 6-6 6m6-6H10a6 6 0 0 0 0 12',
  expand: 'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  upload: 'M12 15V3m-5 5 5-5 5 5M4 16v5h16v-5',
  user: 'M17 8a5 5 0 1 1-10 0 5 5 0 1 1 10 0M3 21a9 7 0 0 1 18 0',
  mail: 'M3 5h18v14H3ZM3 5l9 8 9-8',
  music: 'M9 16V5l11-2v12M9 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0m11-2a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  history: 'M5 5v14m0-14h15M5 12h11M5 19h15',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M6 18 18 6',
  chevron: 'm9 6 6 6-6 6',
  book: 'M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15',
  monitor: 'M3 4h18v13H3zM12 17v4M7 21h10',
  mobile: 'M6 3h12v18H6zM11 18h2',
  folder: 'M2 5q0-1 2-1h5l3 3h8q2 0 2 2v9q0 2-2 2H4q-2 0-2-2ZM2 10h20',
  library: 'M4 4v16M9 4v16M14 5l5 14',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  list: 'M4 6h16M4 12h16M4 18h16',
  drive: 'M3 14h18v6H3zM3 14l3-10h12l3 10M7 17h1M11 17h1',
  draft: 'M5 3h9l5 5v13H5zM14 3v6h5M9 13h6M9 17h4',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
  trash: 'M3 6h18M5 6l1 15h12l1-15M9 5V3h6v2M10 10v7M14 10v7',
  edit: 'M4 16l12-12q1-1 2 0l2 2q1 1 0 2L8 20l-5 1Zm10-10 4 4',
  duplicate: 'M8 8h13v13H8zM4 16H3V3h13v1',
  restore: 'M4 10a8 8 0 1 1 2 8M4 4v6h6M12 8v5l3 2',
  save: 'M3 3h14l4 4v14H3ZM7 3v6h9V3M7 21v-8h10v8',
  eye: 'M2 12Q12-3 22 12 12 27 2 12ZM15 12a3 3 0 1 0-6 0 3 3 0 0 0 6 0',
  code: 'M7 6l-5 6 5 6M17 6l5 6-5 6M14 3l-4 18',
  photo: 'M3 4h18v16H3zM3 17l6-6 5 5 3-3 4 4M16 9a1 1 0 1 1-2 0 1 1 0 0 1 2 0',
  sun: 'M17 12a5 5 0 1 0-10 0 5 5 0 1 0 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1 1m14 14 1 1M20 4l-1 1M5 19l-1 1',
  grip: 'M9 5v.4m6-.4v.4M9 12v.4m6-.4v.4M9 19v.4m6-.4v.4',
  up: 'm6 14 6-6 6 6',
  down: 'm6 10 6 6 6-6',
};
export type Glyph = keyof typeof glyphs;
export function symbol(name: Glyph) {
  return `<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${glyphs[name]}"/></svg>`;
}
export function control(name: Glyph, title: string, handler: () => void) {
  const button = document.createElement('button');
  button.type = 'button';
  button.title = title;
  button.className = 'tool';
  button.setAttribute('aria-label', title);
  button.innerHTML = symbol(name);
  button.addEventListener('click', handler);
  return button;
}
let timer = 0;
import { t, type Key } from './language.ts';
function readableError(error: Error) {
  const code = error.message;
  if (Object.hasOwn(t, code)) return t[code as Key];
  if (code.startsWith('MDX ·'))
    return t.invalid + ' · ' + code.split(' · ').slice(0, 2).join(' · ') + ' · ' + t.mdxHint;
  if (code === 'size') return t.invalid + ' · MB';
  return t.invalid + ' · ' + code.slice(0, 160);
}
export function message(value: unknown) {
  const toast = document.querySelector<HTMLElement>('#toast')!;
  toast.hidden = false;
  toast.textContent = value instanceof Error ? readableError(value) : String(value);
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    toast.hidden = true;
  }, 5500);
}
export async function api<T>(name: string, data: unknown = {}, signal?: AbortSignal): Promise<T> {
  const file = data instanceof File;
  const cloud = document.documentElement.hasAttribute('data-cloud');
  if (file && cloud && data.size > 4000000) throw Error('size');
  const response = await fetch((cloud ? '/api/studio?op=' : '/api/') + name, {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': file ? data.type : 'application/json',
      'X-Studio': cloud ? 'cloud' : 'local',
    },
    body: file ? data : JSON.stringify(data),
  });
  if (response.status === 413) throw Error('size');
  if (cloud && response.status === 401) document.dispatchEvent(new Event('studio:expired'));
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}
