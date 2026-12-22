import ar from '../i18n/ar.json' with { type: 'json' };
import bn from '../i18n/bn.json' with { type: 'json' };
import cs from '../i18n/cs.json' with { type: 'json' };
import da from '../i18n/da.json' with { type: 'json' };
import de from '../i18n/de.json' with { type: 'json' };
import en from '../i18n/en.json' with { type: 'json' };
import es from '../i18n/es.json' with { type: 'json' };
import fa from '../i18n/fa.json' with { type: 'json' };
import fi from '../i18n/fi.json' with { type: 'json' };
import fr from '../i18n/fr.json' with { type: 'json' };
import he from '../i18n/he.json' with { type: 'json' };
import hi from '../i18n/hi.json' with { type: 'json' };
import id from '../i18n/id.json' with { type: 'json' };
import it from '../i18n/it.json' with { type: 'json' };
import ja from '../i18n/ja.json' with { type: 'json' };
import ko from '../i18n/ko.json' with { type: 'json' };
import ms from '../i18n/ms.json' with { type: 'json' };
import nb from '../i18n/nb.json' with { type: 'json' };
import nl from '../i18n/nl.json' with { type: 'json' };
import pl from '../i18n/pl.json' with { type: 'json' };
import ptBR from '../i18n/pt-BR.json' with { type: 'json' };
import ro from '../i18n/ro.json' with { type: 'json' };
import ru from '../i18n/ru.json' with { type: 'json' };
import sv from '../i18n/sv.json' with { type: 'json' };
import th from '../i18n/th.json' with { type: 'json' };
import tr from '../i18n/tr.json' with { type: 'json' };
import uk from '../i18n/uk.json' with { type: 'json' };
import vi from '../i18n/vi.json' with { type: 'json' };
import zhCN from '../i18n/zh-CN.json' with { type: 'json' };
import zhTW from '../i18n/zh-TW.json' with { type: 'json' };
import { preferences } from '../../src/ui/settings.ts';
export type Messages = typeof en;
export type Key = keyof Messages;
export const languages: Record<string, Messages> = {
  ar: ar,
  bn: bn,
  cs: cs,
  da: da,
  de: de,
  en: en,
  es: es,
  fa: fa,
  fi: fi,
  fr: fr,
  he: he,
  hi: hi,
  id: id,
  it: it,
  ja: ja,
  ko: ko,
  ms: ms,
  nb: nb,
  nl: nl,
  pl: pl,
  'pt-BR': ptBR,
  ro: ro,
  ru: ru,
  sv: sv,
  th: th,
  tr: tr,
  uk: uk,
  vi: vi,
  'zh-CN': zhCN,
  'zh-TW': zhTW,
};
import copy from '../../apps/studio/messages.json' with { type: 'json' };
export const cloudText = (id: string) => copy[id as keyof typeof copy] ?? copy.en;
if (typeof document !== 'undefined' && document.documentElement.hasAttribute('data-cloud')) {
  for (const [id, words] of Object.entries(languages)) {
    const c = cloudText(id);
    Object.assign(words, {
      view: c.publish,
      local: 'GitHub · profolio-studio',
      saved: c.saved,
      nextBuild: words.readyHint,
      building: words.saving,
      uploadHint: 'PNG, JPEG, WebP, AVIF · 4 MB',
      draftHint: words.draft + ' · GitHub',
      deleteHint: words.trash + ' · ' + words.restore,
    });
  }
}
const languageKey = 'studio-language';
const stored = preferences.read(languageKey);
export const initialLanguage = stored && Object.hasOwn(languages, stored) ? stored : 'en';
export const t = languages[initialLanguage];
export function localName(id: string) {
  return new Intl.DisplayNames([id], { type: 'language' }).of(id) ?? id;
}
export function setLocale(id: string) {
  document.documentElement.lang = id;
  document.documentElement.dir = ['ar', 'fa', 'he'].includes(id) ? 'rtl' : 'ltr';
  preferences.save(languageKey, id);
}
export function localizeLibrary() {
  setLocale(initialLanguage);
  document.title = 'Profolio Studio · ' + t.library;
  for (const node of document.querySelectorAll<HTMLElement>('[data-t]'))
    node.textContent = t[node.dataset.t as Key];
  for (const attr of ['placeholder', 'aria-label', 'title']) {
    for (const node of document.querySelectorAll<HTMLElement>('[data-' + attr + ']'))
      node.setAttribute(attr, t[node.getAttribute('data-' + attr) as Key]);
  }
  const select = document.querySelector<HTMLSelectElement>('#interface-language')!;
  select.replaceChildren(...Object.keys(languages).map((id) => new Option(localName(id), id)));
  select.value = initialLanguage;
  select.onchange = () => {
    setLocale(select.value);
    location.reload();
  };
}
