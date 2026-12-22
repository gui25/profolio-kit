# Synced Studio on Vercel

Use one protected Preview as the editor for one public, single-page portfolio. The public deployment contains four static files. Its JavaScript reads the published JSON from a public Vercel Blob store on page load. Publishing requires no Git push or rebuild. This option does not edit the full template's MDX blog or language routes.

## One-time setup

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

Choose **Publish → Save and publish on Vercel** to copy the saved revision to public storage. Check for the publication confirmation, then reload the public page after about a minute. Before the first publication the site may show the English example. Treat all published fields, including contact details and links, as public. Coordinate concurrent publications with other editors.

The standard Deploy button and downloaded ZIPs do not provision this setup. Check [Hobby limits](https://vercel.com/docs/plans/hobby) and [Blob usage](https://vercel.com/docs/vercel-blob/usage-and-pricing) before deploying. Autosaves, refreshes, images and visitors consume shared team quotas.
