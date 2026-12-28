---
name: profolio-page
description: Create or change a standalone page, route or navigation item in Profolio Kit.
---

# Create or change a standalone page, route or navigation item

Run from the repository root after npm ci. Follow AGENTS.md.

1. For an editable page, follow the pages collection in designer/state.js, the commands in designer/app.js and the route in sync/public-reader.js. For a compiled route, start in scripts/build.ts and src/layout.ts. Choose the content owner first.

2. Use a stable English slug and a real anchor. Add a single h1, a parent link and the locale switch. Update src/meta.ts, route packaging in sync/package-reader.mjs and the public allowlist when applicable.

3. Open the canonical URL directly with JavaScript disabled. Check back navigation, an unknown slug, a second locale and a narrow screen. Add a regression in tests/release.test.ts or designer/custom-pages.test.mjs.
