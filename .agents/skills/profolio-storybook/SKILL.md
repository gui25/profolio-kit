---
name: profolio-storybook
description: Add components, stories, variants or controls to the hosted Storybook in Profolio Kit.
---

# Add components, stories, variants or controls to the hosted Storybook

Run from the repository root after npm ci. Follow AGENTS.md.

1. Inspect sync/stories.js for the category and existing ID. Use the shared registry and a public fixture. See storybook/prepare.mjs and storybook/show.js for generation and rendering.

2. Define a unique lowercase ID, English label first, localized label, realistic controls and relevant states. Include focus, disabled or empty variants where applicable. Avoid editing generated CSF.

3. Run npm run storybook:build then npm run storybook:test. Inspect the Studio library link and /storybook/ in both themes, English, Brazilian Portuguese and Arabic. Report any checks you could not run.
