---
name: profolio-content
description: Draft an article or portfolio project in MDX in Profolio Kit.
---

# Draft an article or portfolio project in MDX

Run from the repository root after npm ci. Follow AGENTS.md.

1. Run npm run agent -- draft blog keyboard-focus or npm run agent -- draft portfolio design-system with the requested slug. The command creates an English draft only. For edits, read the existing file first.

2. Use src/publishing/content.ts for allowed fields. Keep the same slug across locales. Write a specific title, summary, evidence and contribution. Use public media with credit and alt text. Preserve existing publication status unless asked to change it.

3. Run npm run build and node --test tests/publishing.test.ts. Check headings and code blocks locally. Verify drafts stay out of public HTML and sitemap.
