import { useRef, useState, useEffect } from 'preact/hooks';
import {
  colors,
  contrast,
  original,
  palettes,
  sizes,
  validHex,
  type Appearance,
  type Color,
  type Size,
  type Tokens,
} from '../../../src/site/theme.ts';
import { useStudio, GlyphIcon, Tool, Modes } from './ui.tsx';
import type { Key } from '../language.ts';

const groups: [Key, [Color, Key][]][] = [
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
function Wallpaper({ tokens: v, index: i }: { tokens: Tokens; index: number }) {
  const a = v['track-1'],
    b = v['track-2'],
    c = v['track-3'],
    id = 'sun' + i;
  return (
    <svg
      aria-hidden="true"
      class="wallpaper"
      viewBox="0 0 200 82"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <linearGradient id={id} x1=".12" y1="0" x2=".98" y2=".82">
          <stop stop-color={v.panel} />
          <stop offset=".6" stop-color={v.bg} />
          <stop offset="1" stop-color={v.hot} />
        </linearGradient>
        <linearGradient id={id + 'a'} x1="0" y1="0" x2=".98" y2=".3">
          <stop stop-color={a} />
          <stop offset=".63" stop-color={i === 0 ? '#e43b17' : c} />
          <stop offset="1" stop-color={i === 0 ? '#ea8c30' : b} />
        </linearGradient>
        <linearGradient id={id + 'b'} x1="0" y1="0" x2=".25" y2="1">
          <stop stop-color={v.text} />
          <stop offset="1" stop-color={a} />
        </linearGradient>
      </defs>
      <rect width="200" height="82" fill={'url(#' + id + ')'} />
      <g transform={i % 2 ? 'translate(200 0) scale(-1 1)' : ''}>
        <circle cx={143 - i * 3} cy={31 + i} r={21 + i * 0.7} fill={'url(#' + id + 'b)'} />
        {Array.from({ length: 19 }, (_, n) => (
          <path
            key={n}
            d={
              'M-10 ' +
              (12 + n * 2.8) +
              ' C 35 ' +
              (79 + i * 5) +
              ' 79 ' +
              (2 + n * 3.5) +
              ' 131 ' +
              (50 + n * 1.6) +
              ' S215 ' +
              (6 + n * 4) +
              ' 240 50'
            }
            stroke={'url(#' + id + 'a)'}
            stroke-width="1"
            fill="none"
            opacity=".64"
          />
        ))}
        <path
          d={
            'M-5 ' +
            (38 + i * 3) +
            ' Q56 ' +
            (80 + i) +
            ' 109 ' +
            (55 - i * 2) +
            'T210 ' +
            (41 + i) +
            'V90H-5Z'
          }
          fill={'url(#' + id + 'a)'}
        />
        <path
          d={'M-5 80 Q55 ' + (22 + i * 4) + ' 110 58T210 44V89H-5Z'}
          fill={v.bg}
          opacity=".72"
        />
        <path d={'M-5 75 Q49 ' + (91 - i * 6) + ' 119 66T210 62V89H-5Z'} fill={v.bg} />
      </g>
    </svg>
  );
}
function PaletteList() {
  const { site, t, mode, change } = useStudio();
  const theme = site.theme;
  const selected = palettes.findIndex((p) =>
    colors.every((c) => p.dark[c] === theme.dark[c] && p.light[c] === theme.light[c]),
  );
  return (
    <>
      <div class="setting-line">
        <span>{t.initial}</span>
        <Modes initial />
      </div>
      <div class="palette-caption">
        <h3>{t.palettes}</h3>
        <small>{selected < 0 ? t.custom : palettes[selected].name}</small>
      </div>
      <p class="note">{t.both}</p>
      <div class="swatches">
        {palettes.map((p, index) => (
          <button
            class="palette"
            type="button"
            key={p.name}
            aria-pressed={selected === index}
            onClick={() =>
              change((s) => {
                s.theme.dark = { ...p.dark };
                s.theme.light = { ...p.light };
              })
            }
          >
            <Wallpaper tokens={p[mode]} index={index} />
            {selected === index && (
              <span class="selected">
                <GlyphIcon name="check" />
              </span>
            )}
            <span class="palette-footer">
              <strong>{p.name}</strong>
              <span class="dots">
                {(['bg', 'dim', 'hot', 'track-2', 'track-3'] as const).map((k) => (
                  <i key={k} style={{ background: p[mode][k] }} />
                ))}
              </span>
            </span>
          </button>
        ))}
      </div>
    </>
  );
}
function Token({ token, label, base }: { token: Color; label: string; base: string }) {
  const { t, site, change, mode } = useStudio();
  const current = site.theme[mode][token];
  const [value, setValue] = useState(current);
  useEffect(() => setValue(current), [current, mode]);
  const valid = validHex.test(value);
  const alpha = current.length === 9 ? parseInt(current.slice(7), 16) : 255;
  const id = label + ' · --' + token;
  function update(v: string) {
    setValue(v);
    if (validHex.test(v))
      change((s) => {
        s.theme[mode][token] = v.toLowerCase();
      }, mode + token);
  }
  return (
    <div class="token">
      <div class="token-top">
        <label class="color-picker" style={{ '--tone': current }}>
          <input
            type="color"
            aria-label={id}
            value={current.slice(0, 7)}
            onInput={(e) => update(e.currentTarget.value + current.slice(7))}
          />
        </label>
        <label class="token-label" for={'token-' + token}>
          {label}
          <code dir="ltr">--{token}</code>
        </label>
        <input
          class="hex"
          id={'token-' + token}
          dir="ltr"
          type="text"
          aria-label={id + ' HEX'}
          spellcheck={false}
          aria-invalid={!valid}
          maxLength={9}
          value={value}
          onBlur={() => {
            if (!valid) setValue(current);
          }}
          onInput={(e) => {
            const input = e.currentTarget.value;
            update(!input || input.startsWith('#') ? input : '#' + input);
          }}
        />
        <Tool
          name="restore"
          label={t.reset + ' · ' + id}
          disabled={base === current}
          onClick={() => update(base)}
        />
      </div>
      <div class="alpha">
        <input
          type="range"
          min="0"
          max="255"
          aria-label={t.opacity + ' · ' + id}
          aria-valuetext={Math.round(alpha / 2.55) + '%'}
          value={alpha}
          onInput={(e) =>
            update(
              current.slice(0, 7) +
                (e.currentTarget.value === '255'
                  ? ''
                  : Number(e.currentTarget.value).toString(16).padStart(2, '0')),
            )
          }
        />
        <output>{Math.round(alpha / 2.55)}%</output>
      </div>
    </div>
  );
}
export function Contrast() {
  const { t, site, mode } = useStudio();
  const tokens = site.theme[mode];
  const keys = ['text', 'muted', 'dim', 'hot'] as const;
  const values = keys.map((k) => contrast(tokens[k], tokens.bg, mode));
  const warn = values.some((v) => v < 4.5);
  return (
    <details class={'contrast' + (warn ? ' warn' : '')}>
      <summary>
        <span>{t.contrast}</span>
        <span class="score" role="status">
          {warn ? t.contrastWarning : 'AA'} · {Math.min(...values).toFixed(2)}∶1
        </span>
      </summary>
      <p class="note">{t.contrastHint}</p>
      {keys.map((key, index) => (
        <div class="contrast-line" key={key}>
          <code dir="ltr">--{key} / --bg</code>
          <span>
            {values[index].toFixed(2)}∶1 · {values[index] >= 4.5 ? 'AA' : t.contrastWarning}
          </span>
        </div>
      ))}
    </details>
  );
}
function CodePreview({ tokens }: { tokens: Tokens }) {
  return (
    <pre
      dir="ltr"
      class="code-example"
      aria-hidden="true"
      style={{ background: tokens['code-bg'], color: tokens['code-ink'] }}
    >
      <span style={{ color: tokens.comment }}>{'// theme.ts'}</span>
      {'\n'}
      <span style={{ color: tokens.keyword }}>const</span>
      {' accent = '}
      <span style={{ color: tokens.string }}>{'"' + tokens.accent + '"'}</span>
      {'\n'}
      <span style={{ color: tokens.keyword }}>const</span>
      {' visible = '}
      <span style={{ color: tokens.literal }}>true</span>
    </pre>
  );
}
function TokenList() {
  const { site, t, change, mode } = useStudio();
  const [search, setSearch] = useState('');
  const [reference, setReference] = useState(
    () =>
      palettes.find((p) =>
        colors.every((c) => p.dark[c] === site.theme.dark[c] && p.light[c] === site.theme.light[c]),
      ) ?? original,
  );
  const query = search.trim().toLowerCase();
  const matched = groups
    .map(([key, items]) => ({
      key,
      fields: items
        .map(([token, k]) => ({ token, label: t[k] }))
        .filter((v) => (t[key] + ' --' + v.token + ' ' + v.label).toLowerCase().includes(query)),
    }))
    .filter((g) => g.fields.length > 0);
  const newBase = palettes.find((p) =>
    colors.every((c) => p.dark[c] === site.theme.dark[c] && p.light[c] === site.theme.light[c]),
  );
  useEffect(() => {
    if (newBase) setReference(newBase);
  }, [newBase]);
  const dimensions = Object.keys(sizes) as Size[];
  return (
    <>
      <div class="setting-line">
        <span>{t[mode]}</span>
        <Modes />
      </div>
      <label class="finder">
        <GlyphIcon name="search" />
        <input
          type="search"
          value={search}
          aria-label={t.search}
          placeholder={t.search + ' · --accent'}
          onInput={(e) => setSearch(e.currentTarget.value)}
        />
      </label>
      {matched.map(({ key, fields }, index) => (
        <details class="group" key={key + !!query} open={!!query || index === 0}>
          <summary>
            {t[key]}
            <small>{fields.length}</small>
          </summary>
          {key === 'code' && <CodePreview tokens={site.theme[mode]} />}
          {fields.map(({ token, label }) => (
            <Token key={mode + token} token={token} label={label} base={reference[mode][token]} />
          ))}
        </details>
      ))}
      {!matched.length && <p class="note">{t.empty}</p>}
      {!query && (
        <details class="group" open>
          <summary>
            {t.appearance}
            <small>{t.shared}</small>
          </summary>
          {dimensions.map((key) => (
            <label key={key} class="dimension">
              <span>{t[key]}</span>
              <output>
                {site.theme.dimensions[key]}
                {key === 'width' ? 'rem' : key === 'radius' ? 'px' : '%'}
              </output>
              <input
                type="range"
                min={sizes[key][0]}
                max={sizes[key][1]}
                value={site.theme.dimensions[key]}
                onInput={(e) => {
                  const n = e.currentTarget.valueAsNumber;
                  change((s) => {
                    s.theme.dimensions[key] = n;
                  }, key);
                }}
              />
            </label>
          ))}
        </details>
      )}
    </>
  );
}
function parseTheme(value: unknown): Appearance {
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
export function Themes() {
  const { site, change, t, alert } = useStudio();
  const [tokens, setTokens] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  function download() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(site.theme, null, 2)], { type: 'application/json' }),
    );
    a.download = 'profolio-theme.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  async function upload(file?: File) {
    if (!file) return;
    try {
      if (file.size > 32000) throw Error();
      const theme = parseTheme(JSON.parse(await file.text()));
      change((s) => {
        s.theme = theme;
      });
    } catch {
      alert(t.invalid + ' · JSON');
    }
  }
  return (
    <>
      <div class="page-title">
        <h1>{t.themes}</h1>
        <div class="row-actions">
          <Tool name="upload" label={t.import + ' JSON'} onClick={() => picker.current?.click()} />
          <Tool name="download" label={t.export + ' JSON'} onClick={download} />
          <Tool
            name="restore"
            label={t.reset}
            onClick={() =>
              change((s) => {
                s.theme = structuredClone(original);
              })
            }
          />
        </div>
      </div>
      <input
        ref={picker}
        type="file"
        hidden
        accept=".json,application/json"
        onChange={(e) => {
          void upload(e.currentTarget.files?.[0]);
          e.currentTarget.value = '';
        }}
      />
      <div class="seg wide">
        <button type="button" aria-pressed={!tokens} onClick={() => setTokens(false)}>
          {t.palettes}
        </button>
        <button type="button" aria-pressed={tokens} onClick={() => setTokens(true)}>
          {t.tokens}
          <span class="count">{colors.length}</span>
        </button>
      </div>
      <Contrast />
      {tokens ? <TokenList /> : <PaletteList />}
    </>
  );
}
