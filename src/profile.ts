import type { Site } from './site/schema.ts';
import type english from './content/en.json';

export type Copy = typeof english;
export interface Locale {
  id: string;
  copy: Copy;
  rtl: boolean;
  site?: Site;
}

// The starter describes the kit itself. New sites can replace each field in Studio.
export const profile = {
  name: 'Profolio Kit',
  email: '',
  linkedin: '',
  experience: [
    { company: 'Studio', tech: ['Preact', 'TypeScript', 'MDX'] },
    { company: 'MDX', tech: ['Markdown', 'MDX', 'CSS'] },
    { company: 'GitHub Pages', tech: ['GitHub Actions', 'HTML', 'CSS'] },
  ],
} as const;

export function isStarter(site?: Pick<Site, 'name'>) {
  return (site?.name ?? profile.name) === profile.name;
}

export function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function monthYear(locale: string, iso: string): string {
  const formatter = new Intl.DateTimeFormat(locale, {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
    calendar: 'gregory',
  });
  return formatter.format(new Date(iso + '-01T00:00:00Z'));
}
