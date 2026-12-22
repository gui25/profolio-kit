/** Resolve BCP 47 language preferences without losing traditional Chinese script. */
export function chooseLocale(available: string[], preferences: readonly string[]) {
  for (const language of preferences) {
    let preference: Intl.Locale;
    try {
      preference = new Intl.Locale(language);
    } catch {
      continue;
    }
    const exact = available.find((id) => id === preference.baseName);
    if (exact) return exact;
    let base = preference.language;
    if (base === 'no' || base === 'nn') base = 'nb';
    if (base === 'zh') {
      const id = preference.maximize().script === 'Hant' ? 'zh-TW' : 'zh-CN';
      if (available.includes(id)) return id;
    }
    const match = available.find((id) => id.split('-')[0] === base);
    if (match) return match;
  }
  return 'en';
}
