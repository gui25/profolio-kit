import {
  colors,
  original,
  sizes,
  validHex,
  type Appearance,
  type Color,
  type Size,
} from './theme.ts';
import type { Key } from '../../studio/client/language.ts';

export const groups: [Key, [Color, Key][]][] = [
  [
    'surfaces',
    [
      ['bg', 'background'],
      ['strip', 'alternate'],
      ['subtle', 'subtle'],
      ['panel', 'panel'],
      ['head-bg', 'header'],
    ],
  ],
  [
    'typography',
    [
      ['text', 'text'],
      ['muted', 'muted'],
      ['dim', 'dim'],
    ],
  ],
  [
    'accent',
    [
      ['hot', 'highlight'],
      ['accent', 'accent'],
      ['soft', 'tint'],
      ['selection', 'selection'],
      ['on-selection', 'text'],
    ],
  ],
  [
    'borders',
    [
      ['line', 'line'],
      ['outline', 'outline'],
      ['hover', 'hover'],
      ['grid', 'grid'],
    ],
  ],
  [
    'player',
    [
      ['glow', 'glow'],
      ['track-1', 'track'],
      ['track-2', 'track'],
      ['track-3', 'track'],
    ],
  ],
  [
    'code',
    [
      ['code-bg', 'background'],
      ['code-ink', 'text'],
      ['keyword', 'keyword'],
      ['literal', 'literal'],
      ['string', 'string'],
      ['comment', 'comment'],
    ],
  ],
];
export function parseTheme(value: unknown): Appearance {
  const data = value as Appearance;
  const checked = structuredClone(original);
  if (!data || !['dark', 'light'].includes(data.initial)) throw Error();
  checked.initial = data.initial;
  for (const mode of ['light', 'dark'] as const)
    for (const c of colors) {
      const input = data[mode][c];
      if (typeof input !== 'string' || !validHex.test(input)) throw Error();
      checked[mode][c] = input;
    }
  for (const k of Object.keys(sizes) as Size[]) {
    const v = data.dimensions[k];
    if (!Number.isInteger(v) || v < sizes[k][0] || v > sizes[k][1]) throw Error();
    checked.dimensions[k] = v;
  }
  return checked;
}
export function downloadTheme(theme: Appearance) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(theme, null, 2)], { type: 'application/json' }),
  );
  a.download = 'profolio-theme.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
