import { escapeHtml as esc } from './profile.ts';
import {
  siMdx,
  siPreact,
  siAngular,
  siVuedotjs,
  siSvelte,
  siFigma,
  siJavascript,
  siVite,
  siRedux,
  siDocker,
  siPython,
  siPostgresql,
  siGraphql,
  siGithub,
  siCss,
  siHtml5,
  siAstro,
  siWebpack,
  siReactquery,
  siRust,
  siFlutter,
  siGo,
  siLinux,
  siGit,
  siKubernetes,
  siAndroid,
  siRemix,
  siVercel,
  siVitest,
  siNpm,
  siSwift,
} from 'simple-icons';
import {
  siReact,
  siTypescript,
  siNextdotjs,
  siNodedotjs,
  siTailwindcss,
  siStorybook,
  siJest,
} from 'simple-icons';

export const paths = {
  folder:
    '<path d="M3 5a2 2 0 0 1 2-2h4l3 3h7a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><path d="M3 10h18"/>',
  book: '<path d="M12 6C9 4 6 3.5 2 4v15c4-.5 7 0 10 2 3-2 6-2.5 10-2V4c-4-.5-7 0-10 2Zm0 0v15"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4 12H2m20 0h-2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>',
  moon: '<path d="M20.8 14A9 9 0 0 1 10 3.2a9 9 0 1 0 10.8 10.8Z"/>',
  globe:
    '<circle cx="12" cy="12" r="9.8"/><ellipse cx="12" cy="12" rx="4.3" ry="9.8"/><path d="M2.2 12h19.6"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  menu: '<path d="M3 8h18M3 16h18"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  pin: '<path d="M20 10c0 5.1-8 12-8 12S4 15.1 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.8"/>',
  clock: '<circle cx="12" cy="12" r="9.5"/><path d="M12 6.6V12l3.6 2.2"/>',
  terminal: '<path d="m3 5 7 7-7 7M12 19h9" stroke-width="2.4"/>',
  email:
    '<rect x="2.25" y="4.5" width="19.5" height="15" rx="2.7"/><path d="m3 6 8 6c.6.4 1.4.4 2 0l8-6"/>',
  download: '<path d="M12 2.8V15m-5-5 5 5 5-5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4"/>',
  code: '<path d="m6.5 7-5 5 5 5M17.5 7l5 5-5 5M14.5 3l-5 18"/>',
  layers: '<path d="m12 2 10 5.5L12 13 2 7.5zM2 12l10 5.5L22 12M2 16.5 12 22l10-5.5"/>',
  replay: '<path d="M3 4v6h6M3 10a9 9 0 1 1 .65 6.1"/>',
  back: '<path fill="currentColor" stroke="none" d="M4 5h2.7v14H4zm15 .4v13.2c0 .8-.8 1.2-1.5.8l-9.8-6.6a1 1 0 0 1 0-1.6l9.8-6.6c.7-.4 1.5 0 1.5.8Z"/>',
  next: '<path fill="currentColor" stroke="none" d="M20 5h-2.7v14H20zM5 5.4v13.2c0 .8.8 1.2 1.5.8l9.8-6.6a1 1 0 0 0 0-1.6L6.5 4.6C5.8 4.2 5 4.6 5 5.4Z"/>',
  signal: '<path d="M2 11v2m4-6v10m4-14v18m4-15v12m4-9v6m4-5v4" stroke-width="2.4"/>',
  pause: '<path d="M8.5 5v14m7-14v14" stroke-width="3"/>',
  play: '<path d="M7 4.5v15L19 12Z" fill="currentColor"/>',
  branch:
    '<circle cx="6" cy="5" r="2.5"/><circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="5" r="2.5"/><path d="M6 7.5v9m12-9c0 8-12 2.5-12 9"/>',
  user: '<circle cx="12" cy="7.5" r="4.25"/><path d="M4 21a8 7 0 0 1 16 0"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2.5"/><path d="M5 16a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  plus: '<path d="M4 12h16M12 4v16"/>',
  linkedin:
    '<path fill="currentColor" stroke="none" d="M4 2h16a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm1.24 7.6v9.22h2.88V9.6H5.24Zm1.43-4.63a1.67 1.67 0 1 0 0 3.34 1.67 1.67 0 0 0 0-3.34Zm3.43 4.63v9.22h2.87v-4.56c0-1.2.22-2.37 1.72-2.37 1.47 0 1.49 1.37 1.49 2.45v4.48h2.87v-5.06c0-2.49-.54-4.4-3.44-4.4-1.4 0-2.34.77-2.72 1.5h-.04V9.6H10.1Z"/>',
};
export type IconName = keyof typeof paths;
export const alternatives = {
  briefcase: 'M3 7h18v13H3zM9 7V4h6v3M3 11l9 3 9-3M12 12v4',
  laptop: 'M4 4h16v13H4zM2 20h20',
  braces:
    'M9 4Q5 4 6 9Q6 12 3 12Q6 12 6 15Q5 20 9 20M15 4Q19 4 18 9Q18 12 21 12Q18 12 18 15Q19 20 15 20',
  star: 'm12 2 3.1 6.5 7 .9-5 5 1 7-6.1-3.2-6.1 3.2 1-7-5-5 7-.9Z',
  sparkle: 'M11 3Q11 12 2 12Q11 12 11 21Q11 12 20 12Q11 12 11 3ZM19 2v5m-2.5-2.5h5',
  arrow: 'M5 19 19 5H6m13 0v13',
  send: 'M2 10 22 2l-8 20-3-9Zm9 3L22 2',
  heart: 'M12 21C-7 8 7 0 12 7c5-7 19 1 0 14Z',
  map: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3ZM9 3v15M15 6v15',
  pen: 'M4 17 17 4l3 3L7 20H4zM13 8l3 3M11 20h10',
  stack: 'M2 11h8V3H2zM14 11h8V3h-8zM2 22h8v-7H2zM14 22h8v-7h-8z',
  badge: 'M5 9a7 7 0 1 0 14 0A7 7 0 0 0 5 9M8 15l-1 7 5-3 5 3-1-7',
  bolt: 'M14 2 4 14h7l-1 8 10-12h-7z',
  coffee: 'M3 8h13v6a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6zM16 9h2a3 3 0 0 1 0 6h-2M6 2v2m4-2v2m4-2v2',
  document: 'M5 2h10l4 4v16H5ZM9 11h6M9 15h6M13 2v6h6',
};
export const iconChoices: Record<string, string> = {
  ...paths,
  ...Object.fromEntries(Object.entries(alternatives).map(([k, v]) => [k, '<path d="' + v + '"/>'])),
};
export function icon(
  name: IconName | keyof typeof alternatives,
  overrides?: Record<string, string>,
) {
  const key = overrides?.[name] || name;
  if (key.startsWith('/media/'))
    return '<img src="' + esc(key) + '" alt="" aria-hidden="true" class="icon ' + name + '">';
  const shape = Object.hasOwn(iconChoices, key) ? iconChoices[key] : iconChoices[name];
  return `<svg class="icon ${name}" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${shape}</svg>`;
}

const kitPaths =
  '<path d="M3 4h17c13 0 13 18 0 18h-6v-7h6a2 2 0 0 0 0-4H3Z"/><path d="M3 15h7v14H3Z"/>';
export const kitLogo = `<svg viewBox="0 0 32 32" class="logo" width="32" height="32" aria-hidden="true" fill="currentColor">${kitPaths}</svg>`;
export const kitFavicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="40" height="40"><rect width="40" height="40" rx="9" fill="#101010"/><g fill="#ff6929" transform="translate(4 4)">${kitPaths}</g></svg>`;

export const logo = `<svg viewBox="0 0 44 36" class="logo" aria-hidden="true" fill="currentColor"><path d="M0 34 14 2h7L7 34zm11 0L25 2h7L18 34z"/><path d="m27 32 7-16h7l-7 16z" fill="var(--hot)"/></svg>`;

export const technologies = [
  siReact,
  siNextdotjs,
  siTypescript,
  siNodedotjs,
  siTailwindcss,
  siStorybook,
  siJest,
  siAngular,
  siVuedotjs,
  siSvelte,
  siFigma,
  siJavascript,
  siVite,
  siRedux,
  siDocker,
  siPython,
  siPostgresql,
  siGraphql,
  siGithub,
  siCss,
  siHtml5,
  siAstro,
  siWebpack,
  siReactquery,
  siRust,
  siFlutter,
  siGo,
  siLinux,
  siGit,
  siKubernetes,
  siAndroid,
  siRemix,
  siVercel,
  siVitest,
  siNpm,
  siSwift,
  siMdx,
  siPreact,
];
export type Tech = { label: string; symbol: string };
export const defaultStack = [
  siTypescript,
  siPreact,
  siMdx,
  siNodedotjs,
  siHtml5,
  siCss,
  siGithub,
].map((t) => ({ label: t.title, symbol: t.slug }));
export function technologyList(stack: Tech[] = defaultStack) {
  return stack
    .map((item) => {
      const brand = technologies.find((t) => t.slug === item.symbol);
      const art = brand
        ? '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="' +
          brand.path +
          '"/></svg>'
        : icon('code', { code: item.symbol });
      return '<li>' + art + '<bdi>' + esc(item.label) + '</bdi></li>';
    })
    .join('');
}
