---
name: profolio-block
description: Build a slash command, editable block or interactive preview in Profolio Kit.
---

# Build a slash command, editable block or interactive preview

Run from the repository root after npm ci. Follow AGENTS.md.

1. Follow a similar block through sync/composer.js, sync/rich.js and sync/article-body.js. Inspect src/workshops/catalog.ts for compiled examples.

2. Use validated data, a stable English ID and an accessible static fallback. Register controls and variants in sync/stories.js. Keep executable input and private data out of the renderer.

3. Test insertion by slash and touch, edit, reorder, duplicate, undo, remove, serialize and reload. Compare the published reader with the canvas. Run node --test designer/composer.test.mjs designer/article-body.test.mjs.
