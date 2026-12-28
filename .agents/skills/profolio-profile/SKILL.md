---
name: profolio-profile
description: Update a profile, résumé, experience, technology icon or contact field in Profolio Kit.
---

# Update a profile, résumé, experience, technology icon or contact field

Run from the repository root after npm ci. Follow AGENTS.md.

1. Trace the value from src/site/schema.ts through src/site/storage.ts and src/site/content.ts. Distinguish shared identity from translated values before editing.

2. Keep row identifiers stable. Preserve company links, dates, icon references and translation overrides. Update only the requested field in designer/app.js and sync/native.js for editor behavior changes.

3. Run node --test tests/settings.test.ts after building. Check the printable résumé, the experience list and detail, then reload the editor. Confirm editing an email keeps the heading intact.
