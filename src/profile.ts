import type { Site } from './site/schema.ts';
import type english from './content/en.json';

export type Copy = typeof english;
export interface Locale {
  id: string;
  copy: Copy;
  rtl: boolean;
  site?: Site;
}

// Fictional starter data. Studio writes custom values into content/site.json.
export const profile = {
  name: 'Alex Vale',
  email: 'alex@example.com',
  linkedin: '',
  experience: [
    {
      company: 'Northline Studio',
      role: 'frontend',
      start: '2024-03',
      end: null,
      tech: ['TypeScript', 'Figma', 'Storybook'],
    },
    {
      company: 'Relay Works',
      role: 'fullstack',
      start: '2022-02',
      end: '2024-02',
      tech: ['Node.js', 'PostgreSQL', 'React'],
    },
  ],
  schools: [{ name: 'Westbridge Institute', years: '2018 – 2022' }],
} as const;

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
