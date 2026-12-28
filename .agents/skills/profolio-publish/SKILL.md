---
name: profolio-publish
description: Prepare a Vercel Hobby release or diagnose publishing progress in Profolio Kit.
---

# Prepare a Vercel Hobby release or diagnose publishing progress

Run from the repository root after npm ci. Follow AGENTS.md.

1. Read vercel.json, sync/finish.mjs and sync/package-reader.mjs. Identify static versus live hosting. Check the requested project, environment and public origin without printing secrets.

2. Run npm run check and npm run build:vercel locally. Keep writes in the protected Studio and read only published content publicly. Reuse existing infrastructure. Do not provision paid services or publish drafts.

3. Deploy only with authorization. Check status, canonical HTML, /storybook/, sitemap and a private route without credentials. Distinguish pending propagation from failure. Report the verified deployment and a previous working revision for rollback.
