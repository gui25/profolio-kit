/** All stored colors are CSS hex values. Eight digits preserve alpha without rounding. */
export const dark = {
  bg: '#090909',
  strip: '#0d0d0e',
  panel: '#141414',
  subtle: '#101011',
  'head-bg': '#090909e0',
  text: '#f7f7f7',
  muted: '#adadaf',
  dim: '#99999f',
  accent: '#ff6929',
  hot: '#ff7838',
  soft: '#ff713516',
  line: '#262628',
  outline: '#393939',
  hover: '#ffffff11',
  grid: '#ffffff0d',
  selection: '#f56724',
  'on-selection': '#080808',
  glow: '#e9530d13',
  'track-1': '#ff762f',
  'track-2': '#5ce2f7',
  'track-3': '#cb91ff',
  'code-bg': '#131315',
  'code-ink': '#eeeeee',
  keyword: '#ffa375',
  literal: '#9fcdff',
  string: '#b1ecb8',
  comment: '#aaaaaa',
};
export type Tokens = typeof dark;
export type Mode = 'dark' | 'light';
export type Color = keyof Tokens;
export const colors = Object.keys(dark) as Color[];
const light: Tokens = {
  ...dark,
  bg: '#fcfcfc',
  strip: '#f7f7f7',
  panel: '#ffffff',
  subtle: '#f5f5f5',
  'head-bg': '#fcfcfce0',
  text: '#101011',
  muted: '#4e4e53',
  dim: '#595960',
  accent: '#f4621e',
  hot: '#b9430c',
  soft: '#e6591015',
  line: '#e3e3e4',
  outline: '#cacace',
  hover: '#0000000e',
  grid: '#502f1016',
};
export const sizes = {
  scale: [90, 125, 100],
  width: [60, 96, 76],
  space: [60, 150, 100],
  radius: [0, 28, 9],
} as const;
export type Size = keyof typeof sizes;
export type Appearance = {
  initial: Mode;
  dark: Tokens;
  light: Tokens;
  dimensions: Record<Size, number>;
};
export const original: Appearance = {
  initial: 'dark',
  dark,
  light,
  dimensions: { scale: 100, width: 76, space: 100, radius: 9 },
};
export const validHex = /^#[a-f\d]{6}(?:[a-f\d]{2})?$/i;

function channels(hex: string) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}
function mix(base: string, over: string, ratio: number) {
  const lower = channels(base);
  return (
    '#' +
    channels(over)
      .map((v, i) =>
        Math.round(v * ratio + lower[i] * (1 - ratio))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}
function luminance(hex: string) {
  return channels(hex).reduce((sum, val, i) => {
    const c = val / 255;
    return (
      sum + [0.2126, 0.7152, 0.0722][i] * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
    );
  }, 0);
}
function composite(bg: string, fg: string) {
  return fg.length === 9 ? mix(bg, fg, parseInt(fg.slice(7), 16) / 255) : fg;
}
export function contrast(foreground: string, background: string, mode: Mode) {
  const bg = composite(mode === 'light' ? '#ffffff' : '#000000', background);
  const a = luminance(bg),
    b = luminance(composite(bg, foreground));
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
function palette(
  name: string,
  night: string,
  paper: string,
  accent: string,
  ink: string,
  secondary: string,
  tertiary: string,
) {
  function make(mode: Mode): Tokens {
    const dark = mode === 'dark';
    const bg = dark ? night : paper;
    const text = dark ? mix('#ffffff', paper, 0.46) : night;
    const hot = dark ? accent : ink;
    return {
      bg,
      text,
      strip: mix(bg, hot, 0.05),
      panel: dark ? mix(bg, text, 0.068) : '#ffffff',
      subtle: mix(bg, text, 0.055),
      'head-bg': bg + 'ed',
      muted: mix(bg, text, 0.74),
      dim: mix(bg, text, 0.65),
      accent: hot,
      hot,
      soft: hot + '1c',
      line: mix(bg, text, 0.14),
      outline: mix(bg, text, 0.26),
      hover: text + '13',
      grid: hot + '19',
      selection: accent,
      'on-selection': night,
      glow: hot + '21',
      'track-1': accent,
      'track-2': secondary,
      'track-3': tertiary,
      'code-bg': night,
      'code-ink': paper,
      keyword: accent,
      literal: secondary,
      string: tertiary,
      comment: mix(night, paper, 0.67),
    };
  }
  return { name, dark: make('dark'), light: make('light') };
}
export const palettes = [
  { name: 'Carbon', dark, light },
  palette('Iris', '#121029', '#f7f5ff', '#b8a1ff', '#6441bc', '#7fddff', '#f0a4cc'),
  palette('Laguna', '#071f20', '#effbf8', '#52eaca', '#00675b', '#91e1ff', '#e6f689'),
  palette('Sakura', '#261321', '#fff6f9', '#ff91b8', '#aa2358', '#fea87c', '#c2acf8'),
  palette('Cobalto', '#0a172d', '#f4f8ff', '#71b7ff', '#1454be', '#79ebf0', '#c0a7ff'),
  palette('Duna', '#251c15', '#fff9e9', '#ffc455', '#895008', '#ff987c', '#a5d6ad'),
  palette('Lima', '#151d0e', '#f8fbea', '#baf65e', '#416304', '#7ee5bb', '#ffd983'),
  palette('Neblina', '#151b23', '#f2f6f9', '#c8d9eb', '#395374', '#acb9e9', '#7fe2cc'),
];
/** The build and the interactive preview share the very same CSS output. */
export function themeCss(theme: Appearance) {
  function vars(tokens: Tokens) {
    return colors
      .map((key) => {
        if (!validHex.test(tokens[key])) throw Error('Invalid theme value');
        return '--' + key + ':' + tokens[key];
      })
      .join(';');
  }
  const { scale, width, space, radius } = theme.dimensions;
  return (
    ':root{' +
    vars(theme.dark) +
    ';--cap:' +
    Number(width) +
    'rem;--section-scale:' +
    Number(space) / 100 +
    ';--radius:' +
    Number(radius) +
    'px;font-size:' +
    Number(scale) +
    '%}' +
    ':root[data-theme=light]{' +
    vars(theme.light) +
    '}'
  );
}
