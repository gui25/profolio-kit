# Deploy a portfolio

The root Vercel deployment includes the portfolio, Studio and a public Storybook. Choose synced editing for private drafts across devices, or use browser storage on a static deployment.

## Vercel

For a fresh copy, use the [Deploy button in the README](../README.md#deploy-to-vercel). It opens Vercel’s project creation flow. Choose a private repository under your personal GitHub account if you plan to use the online editor.

If you already have a copy, [import your repository](https://vercel.com/new). If Vercel already deployed it, open the existing project. You only need one website project.

1. Keep **Root Directory** at the repository root. Select **Other** and Node.js 24. Leave command overrides off. [vercel.json](../vercel.json) installs dependencies and runs `npm run build:vercel`.
2. For synced editing, follow the [Studio setup](../README.md#deploy-to-vercel) to set a password and connect private and public Blob stores. The [static option](../README.md#deploy-the-static-mdx-edition) needs neither. It stores edits in your browser.
3. Open `/designer/?lang=en#components`, sign in if prompted, select a built-in component and click **Storybook** to inspect it in Studio or **↗** for a separate tab. The example opens on the portfolio domain. Visit `/storybook/` for the full catalog. Check a story and its Docs page in a signed-out browser.
4. Check the homepage, a language switch and an article. Storybook adds static files only. It requires no additional Function or storage credentials.

**Upgrading an existing copy** — Merge the template changes into your repository, remove any build override that still runs `npm run build`, and redeploy. If the shortcut is missing, verify that `/storybook/catalog.json` returns JSON on the portfolio domain. Separate protected Studio deployments must also use the updated Studio assets. Plain `npm run build`, GitHub Pages and standalone ZIP exports do not bundle the developer catalog.

### Custom domains

The website uses `VERCEL_PROJECT_PRODUCTION_URL` when Vercel supplies it. For a custom domain, add the domain to your website project, set `SITE_ORIGIN` in **Production** to its HTTPS origin, such as `https://portfolio.example.org`, and redeploy. Omit paths and trailing slashes. Check the canonical link on a localized page and the URLs in `/sitemap.xml`. These should point to the public website, never the Studio domain.

## GitHub Pages

1. In your new repository, open **Settings → Pages**. Select **GitHub Actions** as the source.
2. In **Settings → Secrets and variables → Actions → Variables**, add the repository variable `PAGES_MODE` with the value `portfolio`.
3. Commit your changes and push to `main`, or open **Actions → Check and publish → Run workflow** on `main`.
4. Open the deployment link. Check a language switch, a project, the résumé and the contact link.

GitHub supplies the site URL. The packaging step adjusts internal links, styles, manifest, canonical URLs and sitemap for both a repository path and a custom domain. Rerun the workflow after changing the Pages domain. The workflow uses the repository's built-in token. No deploy key or personal access token is required.

A new copy runs checks only until you opt in. The separate `showcase` mode publishes the template demonstration and a sample portfolio. Use `portfolio` to publish your own site. Remove the variable to pause automatic deployments. Revert a source commit to roll back.

## Another static host

Use Node.js 24, run `npm ci`, set `SITE_ORIGIN` to the HTTPS origin without a path or trailing slash, and run `npm run check`. Point the host at `dist/`. The local metadata fallback is `https://example.com`. Replace it for production.

For a subdirectory, run the following after the normal build and deploy the **contents** of `_site/` at that exact path.

```sh
PAGES_URL=https://example.org/work PAGES_MODE=portfolio npm run pages
```

Only publish content intended for visitors. Keep editor backups and credentials out of Git. A public source repository exposes committed drafts even when its deployed site excludes them.
