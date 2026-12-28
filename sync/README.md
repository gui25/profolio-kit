# Synced Studio on Vercel

Use one protected Preview as the editor for one public multilingual portfolio and blog. The public deployment contains four static files. Its JavaScript reads the published JSON from a public Vercel Blob store on page load. Publishing requires no Git push or rebuild. Profiles, project lists and plain-text articles live in a shared workspace. Each language and article has a shareable URL, such as `/?lang=pt-BR&post=hello`. The static reader uses JavaScript. Publishing does not write to your Git history or MDX sources.

## Automated setup

[Create a new project with one command](SETUP.md) after signing into the Vercel CLI. The remaining setup steps are the manual alternative.

## Manual setup

1. Create a dedicated Vercel project with the Other framework preset and no Git integration. Enable Vercel Authentication for all previews. Anyone who can access the preview can edit and publish. Keep preview sharing, public bypass links and untrusted builds off this project.
2. Enable team OIDC for connected resources. Connect two separate Blob stores to **Preview only** using OIDC. Choose private access and the BLOB prefix for drafts, then public access and the PUBLISHED prefix for publications. Check that Preview has `BLOB_STORE_ID` and `PUBLISHED_STORE_ID`. Keep system environment variables enabled. Use your own stores for each copy.
3. From the repository root with Node 24, prepare two fresh directories outside the checkout. Replace the placeholder with the **public** store ID. Only the public store hostname goes into the website. Never supply a token here.

```sh
node sync/package-site.mjs ../studio-preview
node sync/package-site.mjs ../site-build
PUBLIC_STORE_NAME=store_REPLACE_ME VERCEL_ENV=production node ../site-build/build.js
```

4. Deploy only the four files in `../site-build/public` to production as a static site with no install or build step. Deploy `../studio-preview` separately as a Preview to the same project with npm install and the included vercel.json settings. For example, with the Vercel CLI, link each directory to the same existing project when prompted.

```sh
vercel deploy ../site-build/public --prod
vercel deploy ../studio-preview
```

5. Verify that a signed-out visitor is prompted to sign in on the Preview and gets a 404 on the production paths `/api/studio` and `/designer/`. Never promote the editor deployment. Open the protected Preview at `/designer/?lang=pt-BR` for Portuguese or `/designer/?lang=en` for English. Bookmark this Preview URL and update the bookmark after deploying a new editor.

## Editing

Wait for the Vercel sync indicator before switching devices. Changes save locally first and sync privately after five seconds of inactivity. A clean editor checks on focus, reconnect and every two minutes while visible. Use Sync to retry or refresh. If edits conflict, export a JSON backup in Files before choosing a version. Keep the complete encoded request under 4 MB.

**Pages → Trash** uses the same private draft as the rest of the editor. It adds no additional Blob store. Its items count toward the draft limit. Wait for **Saved** before restoring on another device. Private backups include deleted items. Versions saved before deletion remain unchanged.

Choose **Publish → Choose pages** for a selective release, including the first one. A new language starts with a neutral profile. The initial selection creates the public snapshot only if it does not already exist. Subsequent selections check the public revision. Use **Publish entire site** to apply all visible changes, including removals and settings. Check for the publication confirmation, then reload the public page after about a minute. Before the first publication the site may show the English example. Treat all published fields, including contact details and links, as public. Coordinate concurrent publications with other editors.

The standard Deploy button and downloaded ZIPs do not provision this setup. Check [Hobby limits](https://vercel.com/docs/plans/hobby) and [Blob usage](https://vercel.com/docs/vercel-blob/usage-and-pricing) before deploying. Autosaves, refreshes, images and visitors consume shared team quotas.

## Bring existing content into Studio

From a trusted local copy with Node 24 and dependencies installed, run `npm run studio:import -- pt-BR` (or use another supported primary locale). This creates a local `profolio-backup.json` without overwriting an existing backup. Review it privately. Back up any existing workspace in **Files**, then use **Restore backup** in the protected editor. Restoring replaces the working draft and starts private synchronization. Check every language and publish when ready.

The importer reads localized names, headlines, introductions, skills, project summaries and links, and blog entries from the template. Draft MDX files are skipped. It extracts text without executing MDX. Interactive components, covers, custom layouts, résumé sections and media remain in the original sources. Add images in Studio. The cloud editor accepts 100 posts total, 30,000 characters per article and up to 12 projects per language.

## Editing languages and articles

Choose **+ Language** to copy a profile with localized section labels. Supply the translation of your text. Use the same article slug in multiple languages to switch between translations. In **Blog**, select **Include on next publication** for each finished post. Clearing this option removes the post from the next public version. The ZIP exporter includes just the selected profile. JSON backups include all drafts and languages.

## Use the existing template domain

Optionally set `PROFOLIO_PUBLIC_STORE_ID` to the **public** store ID in the original template project's production environment and redeploy the root build. Verify on a separate test deployment first. This replaces the generated site with the static reader, including the language selector and blog. Previous MDX paths are not preserved. Remove the variable and rebuild to return to the original static generator. Keep all store connections on the separate editor project. Never paste a token or private store ID here.
