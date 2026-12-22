# Deploy a portfolio

Edit locally or [set up a private Studio on Vercel](cloud-studio.md). All hosting options below serve the visitor site. Static hosting does not run the local editor.

## GitHub Pages

1. In your new repository, open **Settings → Pages**. Select **GitHub Actions** as the source.
2. In **Settings → Secrets and variables → Actions → Variables**, add the repository variable `PAGES_MODE` with the value `portfolio`.
3. Commit your changes and push to `main`, or open **Actions → Check and publish → Run workflow** on `main`.
4. Open the deployment link. Check a language switch, a project, the résumé and the contact link.

GitHub supplies the site URL. The packaging step adjusts internal links, styles, manifest, canonical URLs and sitemap for both a repository path and a custom domain. Rerun the workflow after changing the Pages domain. The workflow uses the repository's built-in token. No deploy key or personal access token is required.

A new copy runs checks only until you opt in. The separate `showcase` mode publishes the template demonstration and a sample portfolio. Use `portfolio` to publish your own site. Remove the variable to pause automatic deployments. Revert a source commit to roll back.

## Vercel

Import your copy and use the settings in [vercel.json](../vercel.json). The production build uses `VERCEL_PROJECT_PRODUCTION_URL` when available. For a custom domain, set `SITE_ORIGIN` to the final HTTPS origin and rebuild. Deploying from the README button gives you a fresh starter. To publish edits you already made, import your existing repository.

## Another static host

Use Node.js 24, run `npm ci`, set `SITE_ORIGIN` to the HTTPS origin without a path or trailing slash, and run `npm run check`. Point the host at `dist/`. The local metadata fallback is `https://example.com`. Replace it for production.

For a subdirectory, run the following after the normal build and deploy the **contents** of `_site/` at that exact path.

```sh
PAGES_URL=https://example.org/work PAGES_MODE=portfolio npm run pages
```

Only publish content intended for visitors. Keep editor backups and credentials out of Git. A public source repository exposes committed drafts even when its deployed site excludes them.
