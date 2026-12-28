---
name: profolio-test
description: Reproduce a bug, add automated coverage or verify a change in Profolio Kit.
---

# Reproduce a bug, add automated coverage or verify a change

Run from the repository root after npm ci. Follow AGENTS.md.

1. Capture the smallest failing case and the expected result. Match tests/_.test.ts for the build and designer/_.test.mjs for the editor or reader. Use isolated fixtures.

2. Run npm run build before tests that read dist. Run node --test with the affected test path. Confirm the regression fails before the fix and passes afterward. Keep assertions about observable behavior.

3. Run npm run check. Include npm run storybook:build and npm run storybook:test for registry changes. Report commands, failures and untested browsers separately.
