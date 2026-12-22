import { palettes, original, type Mode } from '../src/site/theme.ts';
import type { Site } from '../src/site/schema.ts';

export interface Selection {
  name: string;
  role: string;
  language: string;
  palette: number;
  mode: Mode;
}
export const storageKey = (path: string) => 'profolio-demo:' + path;
export function appearance(index: number, mode: Mode) {
  const { dark, light } = palettes[index] ?? palettes[0];
  return { ...original, dark, light, initial: mode };
}
export function customize(defaults: Site, input: Selection) {
  const site = structuredClone(defaults);
  if (input.name.trim()) site.name = input.name.trim();
  if (input.role.trim() && Object.hasOwn(site.texts, input.language))
    site.texts[input.language].role = input.role.trim();
  site.theme = appearance(input.palette, input.mode);
  return site;
}
export function readSelection(root: string): Selection | undefined {
  try {
    const data = JSON.parse(sessionStorage.getItem(storageKey(root)) ?? 'null');
    if (
      data &&
      typeof data.name === 'string' &&
      typeof data.role === 'string' &&
      typeof data.language === 'string' &&
      Number.isInteger(data.palette) &&
      palettes[data.palette] &&
      ['dark', 'light'].includes(data.mode)
    )
      return data;
  } catch {
    /* Storage is optional in a private tab. */
  }
}
