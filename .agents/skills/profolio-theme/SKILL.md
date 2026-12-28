---
name: profolio-theme
description: Change tokens, responsive layout, accessibility or motion in Profolio Kit.
---

# Change tokens, responsive layout, accessibility or motion

Run from the repository root after npm ci. Follow AGENTS.md.

1. Inspect src/site/theme.ts, src/styles and the appearance model in designer/state.js. Identify the token shared by the public UI, Studio and stories.

2. Adjust both palettes and sync/native.js if necessary. Keep visible focus, sufficient contrast and reduced motion. Separate the visitor preference from the initial published theme.

3. Run npm run build. Compare 320, 390 and 1440 px, keyboard navigation, RTL and 200% zoom. Test a clean visitor and a returning visitor. Verify no overlay hides the focused field.
