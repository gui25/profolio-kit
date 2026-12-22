import { profile, type Copy, type Locale } from '../profile.ts';
import { defaultStack } from '../icons.ts';
import { tracks } from '../visual/tracks.ts';
import { original } from './theme.ts';
import type { Site } from './schema.ts';

export const languages = ['en', 'es'];
export function defaults(locales: Locale[]): Site {
  function translate<T>(fn: (copy: Copy) => T): Record<string, T> {
    return Object.fromEntries(locales.map((l) => [l.id, fn(l.copy)]));
  }
  return {
    version: 1,
    name: profile.name,
    email: profile.email,
    linkedin: profile.linkedin,
    timezone: 'UTC',
    logo: '',
    favicon: '',
    share: '',
    icons: {},
    stack: structuredClone(defaultStack),
    player: { artist: 'Sonora', address: 'demo.local', tracks: [...tracks] },
    sections: ['experience', 'portfolio', 'blog', 'about', 'contact'],
    hidden: [],
    jobs: profile.experience.map((job, index) => ({
      rowId: 'job-' + index,
      company: job.company,
      start: job.start,
      end: job.end,
      tech: [...job.tech],
      values: translate((t) => ({
        title: t[job.role],
        summary: t.jobs[index].summary,
        details: [...t.jobs[index].details],
      })),
    })),
    schools: profile.schools.map((s, i) => ({
      rowId: 'school-' + i,
      ...s,
      values: translate((t) => t.degrees[i]),
    })),
    languages: languages.map((tag, i) => ({
      rowId: 'language-' + i,
      tag,
      values: translate((t) => ({ name: t.spoken[i], level: i === 1 ? t.professional : t.native })),
    })),
    texts: translate((t) => {
      const fields: Record<string, string> = { network: 'LinkedIn' };
      for (const [key, value] of Object.entries(t))
        if (
          typeof value === 'string' &&
          !['frontend', 'fullstack', 'native', 'professional'].includes(key)
        )
          fields[key] = value;
      for (const [key, value] of Object.entries(t.demo)) fields['demo.' + key] = value;
      return fields;
    }),
    seo: translate(() => ({
      title: '',
      description: '',
      shareTitle: '',
      shareDescription: '',
      image: '',
      resume: '',
    })),
    theme: structuredClone(original),
  };
}
/** New rows keep their source language until a translation is provided. */
export function translation<T>(values: Record<string, T>, id: string) {
  return values[id] ?? values.en ?? values['pt-BR'] ?? Object.values(values)[0];
}
export function resolveLocale(site: Site, id: string): Locale & { site: Site } {
  const words = site.texts[id];
  const copy = {
    ...words,
    demo: Object.fromEntries(
      Object.entries(words)
        .filter(([k]) => k.startsWith('demo.'))
        .map(([k, v]) => [k.slice(5), v]),
    ),
    jobs: site.jobs.map((job) => translation(job.values, id)),
    degrees: site.schools.map((s) => translation(s.values, id)),
    spoken: site.languages.map((l) => translation(l.values, id).name),
  } as unknown as Copy;
  return { site, id, copy, rtl: ['ar', 'fa', 'he'].includes(id) };
}
export function seoText(locale: Locale) {
  const { site, id, copy } = locale;
  const custom = site?.seo[id];
  const employer = site
    ? site.jobs.find((j) => !j.end)?.company
    : profile.experience.find((j) => !j.end)?.company;
  const title = custom?.title.trim() || [site?.name ?? profile.name, copy.role].join(' — ');
  const skills = (
    site?.stack.slice(0, 3).map((i) => i.label) ?? ['React', 'Next.js', 'TypeScript']
  ).join(', ');
  const summary = [copy.role, employer, skills, copy.location].filter(Boolean).join(' · ');
  const opening = new Intl.Segmenter(id, { granularity: 'sentence' })
    .segment(copy.intro)
    .containing(0)
    ?.segment.trim();
  const candidate = opening + ' ' + summary;
  const description =
    custom?.description.trim() || (opening && candidate.length <= 160 ? candidate : summary);
  return {
    title,
    description,
    shareTitle: custom?.shareTitle.trim() || title,
    shareDescription: custom?.shareDescription.trim() || description,
    employer,
  };
}
