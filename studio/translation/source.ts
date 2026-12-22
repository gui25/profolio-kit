/** Only this locale identifier is bundled in the editor. Credentials are server-only. */
export const sourceLocale: string = process.env.STUDIO_SOURCE_LOCALE || 'en';
export const checkLocale = sourceLocale === 'en' ? 'es' : 'en';
export const sourceLabel = sourceLocale.toUpperCase();
