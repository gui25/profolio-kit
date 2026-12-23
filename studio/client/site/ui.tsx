import { createContext, type ComponentChildren } from 'preact';
import { useContext, useRef } from 'preact/hooks';
import { api, symbol, type Glyph } from '../dom.ts';
import { languages, localName, type Messages } from '../language.ts';
import { icon, type IconName } from '../../../src/icons.ts';
import type { Site } from '../../../src/site/schema.ts';
import type { Mode } from '../../../src/site/theme.ts';

export type Change = (recipe: (value: Site) => void, key?: string) => void;
export type State = {
  site: Site;
  change: Change;
  lang: string;
  ui: string;
  t: Messages;
  mode: Mode;
  setMode: (v: Mode) => void;
  alert: (s: string) => void;
};
export const Studio = createContext<State | null>(null);
export const useStudio = () => useContext(Studio)!;
export function GlyphIcon({ name }: { name: Glyph }) {
  return (
    <span class="glyph" aria-hidden="true" dangerouslySetInnerHTML={{ __html: symbol(name) }} />
  );
}
export function SiteIcon({ name, choice }: { name: IconName; choice?: string }) {
  return (
    <span
      class="glyph"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: icon(name, choice ? { [name]: choice } : undefined) }}
    />
  );
}
export function Tool({
  name,
  label,
  onClick,
  active,
  disabled,
  extra,
}: {
  name: Glyph;
  label: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  extra?: string;
}) {
  return (
    <button
      type="button"
      class={'tool ' + (extra ?? '')}
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
    >
      <GlyphIcon name={name} />
    </button>
  );
}
export function Language({
  value,
  label,
  onChange,
}: {
  value: string;
  label: string;
  onChange: (id: string) => void;
}) {
  return (
    <label class="lang" title={label}>
      <GlyphIcon name="globe" />
      <select aria-label={label} value={value} onChange={(e) => onChange(e.currentTarget.value)}>
        {Object.keys(languages).map((id) => (
          <option key={id} value={id} lang={id} dir="auto">
            {localName(id)}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Heading({
  children,
  shared = false,
  meta,
}: {
  children: ComponentChildren;
  shared?: boolean;
  meta?: string;
}) {
  const { t, lang } = useStudio();
  return (
    <div class="heading">
      <h2>{children}</h2>
      <small>{meta ?? (shared ? t.shared : lang)}</small>
    </div>
  );
}
type FieldProps = {
  label: string;
  value: string;
  set: (v: string) => void;
  rows?: number;
  hint?: string;
  type?: string;
  max?: number;
  optional?: boolean;
  placeholder?: string;
  list?: string;
  code?: boolean;
  language?: string;
};
export function Field({
  label,
  value,
  set,
  rows,
  hint,
  type = 'text',
  max = 180,
  optional = false,
  placeholder,
  list,
  code = false,
  language,
}: FieldProps) {
  const attrs = {
    value,
    placeholder,
    dir: (code ? 'ltr' : 'auto') as 'ltr' | 'auto',
    lang: language,
    required: !optional,
    autoComplete: type === 'email' ? 'section-portfolio-contact email' : 'off',
    maxLength: max,
    onInput: (e: Event) => set((e.currentTarget as HTMLInputElement).value),
  };
  return (
    <label class="field">
      <span>{label}</span>
      {rows ? (
        <textarea {...attrs} rows={rows} />
      ) : (
        <input
          {...attrs}
          type={type}
          list={list}
          pattern={type === 'url' ? 'https://.+' : undefined}
        />
      )}
      {hint && <small>{hint}</small>}
    </label>
  );
}
export function Upload({
  label,
  value,
  set,
  pdf = false,
}: {
  label: string;
  value: string;
  set: (url: string) => void;
  pdf?: boolean;
}) {
  const { t, alert } = useStudio();
  const picker = useRef<HTMLInputElement>(null);
  const cloud = document.documentElement.hasAttribute('data-cloud');
  const pdfHint = cloud ? 'PDF · 4 MB' : 'PDF · 10 MB';
  async function pick(file?: File) {
    if (!file) return;
    if (file.size > (cloud ? 4000000 : (pdf ? 10 : 8) * 1024 * 1024)) {
      alert(pdf ? pdfHint : t.uploadHint);
      return;
    }
    try {
      const data = await api<{ url: string }>(pdf ? 'resume' : 'image', file);
      set(data.url);
    } catch {
      alert(t.invalid + ' · ' + (pdf ? 'PDF' : t.uploadHint));
    }
  }
  return (
    <div class="upload">
      <div>
        <button
          type="button"
          class={'pick' + (value ? ' filled' : '')}
          onClick={() => picker.current?.click()}
          aria-label={label}
          title={pdf ? pdfHint : t.uploadHint}
        >
          {value && !pdf ? (
            <img src={value} alt="" />
          ) : (
            <GlyphIcon name={pdf ? 'draft' : 'photo'} />
          )}
          <span>
            {label}
            <small>{pdf ? pdfHint : t.upload}</small>
          </span>
          <GlyphIcon name="upload" />
        </button>
        {value && <Tool label={t.remove + ' · ' + label} name="close" onClick={() => set('')} />}
      </div>
      <input
        type="file"
        ref={picker}
        hidden
        accept={pdf ? 'application/pdf' : 'image/png,image/jpeg,image/webp,image/avif'}
        onChange={(e) => {
          void pick(e.currentTarget.files?.[0]);
          e.currentTarget.value = '';
        }}
      />
    </div>
  );
}
export function RowActions({
  index,
  count,
  label,
  move,
  remove,
}: {
  index: number;
  count: number;
  label: string;
  move: (n: number) => void;
  remove?: () => void;
}) {
  const { t } = useStudio();
  return (
    <div class="row-actions">
      <Tool
        name="up"
        label={t.up + ' · ' + label}
        onClick={() => move(index - 1)}
        disabled={!index}
      />
      <Tool
        name="down"
        label={t.down + ' · ' + label}
        onClick={() => move(index + 1)}
        disabled={index === count - 1}
      />
      {remove && (
        <Tool name="trash" label={t.remove + ' · ' + label} extra="danger" onClick={remove} />
      )}
    </div>
  );
}
export function Add({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button class="add" type="button" onClick={onClick}>
      <GlyphIcon name="plus" />
      {label}
    </button>
  );
}
export function reorder<T>(items: T[], i: number, j: number) {
  if (j >= 0 && j < items.length) items.splice(j, 0, ...items.splice(i, 1));
}
export function Switch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label class="switch">
      <span>{label}</span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(e) => onChange(e.currentTarget.checked)}
      />
    </label>
  );
}
export function Modes({ initial = false }: { initial?: boolean }) {
  const { t, mode, setMode, site, change } = useStudio();
  return (
    <div class="seg" role="group" aria-label={initial ? t.initial : t.theme}>
      {(['dark', 'light'] as const).map((v) => (
        <button
          key={v}
          type="button"
          aria-pressed={(initial ? site.theme.initial : mode) === v}
          onClick={() => {
            setMode(v);
            if (initial)
              change((s) => {
                s.theme.initial = v;
              });
          }}
          title={t[v]}
          aria-label={t[v]}
        >
          <GlyphIcon name={v === 'light' ? 'sun' : 'moon'} />
          {initial ? t[v] : null}
        </button>
      ))}
    </div>
  );
}
