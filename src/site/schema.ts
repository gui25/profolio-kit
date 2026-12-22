import { z } from 'zod';
import { colors, validHex, sizes, type Size } from './theme.ts';
import { iconChoices, paths, technologies } from '../icons.ts';

const label = z.string().trim().min(1).max(180);
const text = z.string().trim().min(1).max(10000);
const lang = z.string().regex(/^[a-z]{2}(?:-[A-Z]{2})?$/);
const file = z.string().regex(/^\/media\/[a-f0-9-]+\.webp$/);
const image = file.or(z.literal(''));
const https = z.url({ protocol: /^https$/ }).max(1024);
const icon = z
  .string()
  .refine((k) => Object.hasOwn(iconChoices, k))
  .or(file);
const month = z.string().regex(/^\d{4}-(?:0[1-9]|1[0-2])$/);
const tokens = z.record(z.enum(colors), z.string().regex(validHex));
const dimension = (key: Size) => z.number().int().min(sizes[key][0]).max(sizes[key][1]);
export const appearanceSchema = z.strictObject({
  initial: z.enum(['dark', 'light']),
  dark: tokens,
  light: tokens,
  dimensions: z.strictObject({
    width: dimension('width'),
    radius: dimension('radius'),
    scale: dimension('scale'),
    space: dimension('space'),
  }),
});
const seo = z.strictObject({
  title: z.string().max(160),
  description: z.string().max(400),
  shareTitle: z.string().max(160),
  shareDescription: z.string().max(400),
  image,
  resume: https.or(z.string().regex(/^\/media\/[a-f0-9-]+\.pdf$/)).or(z.literal('')),
});
const rowId = z
  .string()
  .regex(/^[a-z0-9-]{1,72}$/i)
  .optional();
const labels = z.record(lang, text);
const translated = z.record(
  lang,
  z.strictObject({ title: label, summary: text, details: z.array(text).max(48) }),
);
const job = z
  .strictObject({
    rowId,
    company: label,
    start: month.or(z.literal('')),
    end: month.nullable(),
    tech: z.array(label).max(52),
    values: translated,
  })
  .refine((row) => row.end === null || Boolean(row.start && row.start <= row.end), {
    path: ['end'],
  });
export const sectionKeys = ['experience', 'portfolio', 'blog', 'about', 'contact'] as const;
export type Section = (typeof sectionKeys)[number];
export const siteSchema = z.strictObject({
  version: z.literal(1),
  name: label,
  email: z.email().or(z.literal('')),
  linkedin: https.or(z.literal('')),
  timezone: z
    .string()
    .max(80)
    .refine((zone) => {
      try {
        new Intl.DateTimeFormat('en', { timeZone: zone });
        return true;
      } catch {
        return false;
      }
    }),
  logo: image,
  favicon: image,
  share: image,
  icons: z.record(
    z.string().refine((k) => Object.hasOwn(paths, k)),
    icon,
  ),
  stack: z
    .array(
      z.strictObject({
        label,
        symbol: icon.or(z.string().refine((k) => technologies.some((t) => t.slug === k))),
      }),
    )
    .max(32),
  player: z.strictObject({ artist: label, address: label, tracks: z.array(label).length(3) }),
  sections: z
    .array(z.enum(sectionKeys))
    .length(sectionKeys.length)
    .refine((items) => new Set(items).size === sectionKeys.length),
  hidden: z.array(z.enum([...sectionKeys, 'player', 'stack', 'resume'])).max(8),
  jobs: z.array(job).max(50),
  schools: z.array(z.strictObject({ rowId, name: label, years: label, values: labels })).max(36),
  languages: z
    .array(
      z.strictObject({
        rowId,
        tag: lang,
        values: z.record(lang, z.strictObject({ name: label, level: label })),
      }),
    )
    .max(48),
  texts: z.record(lang, z.record(z.string().regex(/^[A-Za-z]+(?:\.[A-Za-z]+)?$/), text)),
  seo: z.record(lang, seo),
  theme: appearanceSchema,
});
export type Site = z.infer<typeof siteSchema>;
export type Job = Site['jobs'][number];
export type Visibility = Site['hidden'][number];
export type Seo = Site['seo'][string];
