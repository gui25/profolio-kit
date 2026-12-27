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

// Search in the visitor's language as well as the language's own name.
// Preserve combining marks in Indic scripts, where they can change a syllable.
function fold(text: string) {
  return text
    .normalize('NFD')
    .toLowerCase()
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
    .normalize('NFC')
    .replace(/[_-]/g, ' ');
}
export function localeSearch(locale: string) {
  const labels =
    typeof Intl.DisplayNames === 'function'
      ? [locale, 'en'].map((lang) => new Intl.DisplayNames(lang, { type: 'language' }))
      : [];
  return (tag: string, name: string) => {
    const names = labels.map((label) => label.of(tag));
    const values = fold([name, tag, ...names].join(' '));
    return {
      localName: names[0] && fold(names[0]) !== fold(name) ? names[0] : tag,
      matches: (query: string) =>
        fold(query.trim())
          .split(/\s+/)
          .every((word) => values.includes(word)),
    };
  };
}
