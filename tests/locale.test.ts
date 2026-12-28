import { readLocales } from '../src/locales.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { escapeHtml, monthYear } from '../src/profile.ts';
import { chooseLocale, localeSearch, matchingLocale } from '../src/ui/language.ts';

const locales = readLocales();
const supported = locales.map((locale) => locale.id);

test('locale resolution honors order, regions, scripts and unrecognized language tags', () => {
  const cases: [string[], string][] = [
    [['en-CA', 'pt-BR'], 'en'],
    [['pt', 'es'], 'pt-BR'],
    [['es-AR'], 'es'],
    [['zh-Hant-HK'], 'zh-TW'],
    [['zh-SG'], 'zh-CN'],
    [['zh-TW'], 'zh-TW'],
    [['no'], 'nb'],
    [['iw-IL'], 'he'],
    [['not_valid', 'hr', 'de-AT'], 'de'],
    [[], 'en'],
    [['<script>', '../../news'], 'en'],
  ];
  for (const [requested, expected] of cases)
    assert.equal(chooseLocale(supported, requested), expected);
  for (const id of supported) assert.equal(chooseLocale(supported, [id]), id);
});

test('translations keep all data, including variable-length sections and achievements', () => {
  const reference = locales.find((l) => l.id === 'en')!.copy;
  const schema = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(schema);
    if (typeof value === 'object' && value !== null)
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, schema(v)]));
    assert.ok(
      typeof value === 'string' && value.trim() && !/[<>\ufffd]/u.test(value),
      'Translation must be plain, nonempty text',
    );
    return 'string';
  };
  const canonical = schema(reference);
  assert.equal(new Set(supported).size, locales.length);
  assert.equal(new Set(locales.map((l) => l.copy.language)).size, locales.length);
  for (const { id, copy } of locales) {
    assert.deepEqual(schema(copy), canonical, id);
    assert.ok(copy.intro.trim().length > 10, id);
    assert.ok(
      copy.jobs.every((job) => job.summary.trim().length),
      id,
    );
  }
});

test('on-screen career dates stay Gregorian in all locales', () => {
  for (const { id } of locales) {
    const digits = new Intl.NumberFormat(id, { useGrouping: false });
    assert.ok(monthYear(id, '2025-05').includes(digits.format(2025)), id);
  }
});

test('plain text is safely escaped for attributes and content', () => {
  assert.equal(escapeHtml(`<i>"'&`), '&lt;i&gt;&quot;&#39;&amp;');
});

test('the language picker accepts localized names, native names, plain Latin text and region tags', () => {
  for (const locale of locales) {
    const lookup = localeSearch(locale.id);
    for (const { id, copy } of locales) {
      const { matches } = lookup(id, copy.language);
      assert.ok(matches(copy.language) && matches(id) && matches(' '));
      assert.equal(matches('not-a-language-1234'), false);
    }
  }
  const pick = localeSearch('pt-BR');
  assert.ok(pick('ja', '日本語').matches('Japones'));
  assert.ok(pick('ja', '日本語').matches('Japanese'));
  assert.ok(pick('zh-TW', '繁體中文').matches('zh_tw'));
  assert.equal(pick('zh-CN', '简体中文').matches('zh_tw'), false);
  assert.ok(localeSearch('ar')('pt-BR', 'Português').matches('portugues'));
});

test('language picker Enter handles regional codes and ambiguous scripts', () => {
  assert.equal(matchingLocale(['pt-BR', 'en', 'es'], 'pt'), 'pt-BR');
  assert.equal(matchingLocale(['zh-CN', 'zh-TW'], 'zh'), undefined);
  assert.equal(matchingLocale(['zh-CN', 'zh-TW'], ' zH_tW '), 'zh-TW');
  assert.equal(matchingLocale(['en', 'en-US'], 'en'), 'en');
  assert.equal(matchingLocale(['fr'], 'français'), 'fr');
  assert.equal(matchingLocale([], 'unknown'), undefined);
});
