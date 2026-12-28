# Working on Profolio Kit

Use Node 22.18+ and npm ci from the repository root. Read the matching workflow before editing. Combine workflows for changes across layers.

- [profolio-page](.agents/skills/profolio-page/SKILL.md) — Create or change a standalone page, route or navigation item.
- [profolio-content](.agents/skills/profolio-content/SKILL.md) — Draft an article or portfolio project in MDX.
- [profolio-profile](.agents/skills/profolio-profile/SKILL.md) — Update a profile, résumé, experience, technology icon or contact field.
- [profolio-block](.agents/skills/profolio-block/SKILL.md) — Build a slash command, editable block or interactive preview.
- [profolio-storybook](.agents/skills/profolio-storybook/SKILL.md) — Add components, stories, variants or controls to the hosted Storybook.
- [profolio-theme](.agents/skills/profolio-theme/SKILL.md) — Change tokens, responsive layout, accessibility or motion.
- [profolio-localize](.agents/skills/profolio-localize/SKILL.md) — Translate content, adjust SEO or repair language fallback.
- [profolio-test](.agents/skills/profolio-test/SKILL.md) — Reproduce a bug, add automated coverage or verify a change.
- [profolio-publish](.agents/skills/profolio-publish/SKILL.md) — Prepare a Vercel Hobby release or diagnose publishing progress.

## Shared conventions

Write identifiers, new filenames, documentation, comments, test names, source copy and default examples in English. Keep translations in their own locale or existing bilingual registry. Preserve proper names, explicit language choices and manual translations.

Edit source files. Leave dist, generated stories, build caches and installed dependencies alone. Preserve unpublished work. Keep credentials, private fixtures and personal data out of public artifacts. Local tasks require no API key or Vercel account.

Run npm run check before delivery. Report changed files, verification and outstanding limitations. Ask before publishing unless the user already authorized that target.
