---
name: profolio-localize
description: Translate content, adjust SEO or repair language fallback in Profolio Kit.
---

# Translate content, adjust SEO or repair language fallback

Run from the repository root after npm ci. Follow AGENTS.md.

1. Check src/locales.ts, src/content/en.json and studio/translation/source.ts. Read the source entry and any manual target overrides.

2. Start in English unless the user specifies another source. Preserve MDX structure, URLs and brand names. Use a matching slug in the target locale. Keep canonical, hreflang, x-default and sitemap entries consistent in src/meta.ts and sync/search-index.js.

3. Build and run node --test tests/locale.test.ts tests/translation.test.ts. Check the rendered head, language switcher, missing translation fallback and RTL. Never send private drafts to an external translator.
