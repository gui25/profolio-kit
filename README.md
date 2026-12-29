# Profolio Kit

<p align="center">
  <a href="https://profolio-kit.vercel.app/">
    <picture>
      <source media="(prefers-reduced-motion: reduce)" srcset="./docs/cover.svg">
      <img src="./docs/cover-motion.svg" width="100%" alt="Profolio Kit. Edit your name directly on the page. Includes 30 languages and Storybook.">
    </picture>
  </a>
</p>

<p align="center">
  <strong>A portfolio for people in every field. A free visual editor, included.</strong>
</p>

<p align="center">
  <strong><a href="https://profolio-kit.vercel.app/">View live demo</a></strong> ·
  <a href="https://gui25.github.io/profolio-kit/preview/designer/?lang=en">Tour Studio</a> ·
  <a href="https://profolio-kit.vercel.app/storybook/">Explore Storybook</a> ·
  <a href="https://gui25.github.io/profolio-kit/">Try your name and colors</a> ·
  <strong><a href="https://github.com/gui25/profolio-kit/generate">Use this template</a></strong>
</p>

<p align="center">
  <a href="https://github.com/gui25/profolio-kit/actions/workflows/ci.yml"><img src="https://github.com/gui25/profolio-kit/actions/workflows/ci.yml/badge.svg" alt="Build and tests"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-292929" alt="MIT license"></a>
</p>

## Why I built Profolio Kit

An architect should be able to put a floor plan before the finished photos. A teacher should be able to show how a lesson evolved. Neither should have to learn web development or pay for another subscription to make that change.

I built Profolio Kit to put a well-crafted portfolio within anyone’s reach. You get the same visual editor, components and publishing tools I use for [my own portfolio](https://gui25-portfolio.vercel.app/en/). The template gives you a starting point. **Studio lets you keep it yours**, from your phone or computer.

[Read the story behind the project](https://gui25-portfolio.vercel.app/en/blog/profolio-kit/) · [Get started on Vercel](#deploy-to-vercel)

## See Studio in action

Imagine you’re presenting an apartment renovation called **Casa Sol**. The most important decision is easier to see in the original floor plan.

<a href="https://gui25.github.io/profolio-kit/preview/designer/?lang=en"><img src="./docs/studio-insert.svg" width="49%" alt="In Casa Sol, type a slash, choose Image and insert a floor plan."> <img src="./docs/studio-order.svg" width="49%" alt="Drag Casa Sol from third to first in your homepage highlights."></a>

1. **Tell the story in your own order.** Open the project in **Pages**, click where the drawing belongs, type `/` and choose **Image**. Upload the plan and describe it for readers who use screen readers.
2. **Choose what visitors see first.** In **Homepage highlights**, drag Casa Sol to the top or use the move buttons. Select **Apply**. The full project list keeps its order.
3. **Check the result on a phone.** On desktop, choose **Phone** to check the narrow layout. On mobile, open **Preview**. Return to the page to adjust a title or swap an image. In the connected Studio, drafts stay private until you publish.

These animations illustrate the workflow. [See the actual desktop and mobile screens](https://gui25.github.io/profolio-kit/preview/designer/?lang=en) or [try your name and colors](https://gui25.github.io/profolio-kit/).

## Deploy to Vercel

The easiest way to get your own Studio is to deploy the template. You’ll need a Git account and a Vercel account. **No terminal, paid editor or separate server to manage.** For a personal, non-commercial portfolio, you can use [Vercel Hobby](https://vercel.com/docs/plans/hobby) within its included usage limits.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fgui25%2Fprofolio-kit&env=STUDIO_PASSWORD&envDescription=Use%20a%20random%20Studio%20password%20of%20at%20least%2020%20characters.%20Save%20it%20to%20sign%20in%20at%20%2Fdesigner%2F.&stores=%5B%7B%22type%22%3A%22blob%22%2C%22access%22%3A%22private%22%2C%22envVarPrefix%22%3A%22DRAFT%22%7D%2C%7B%22type%22%3A%22blob%22%2C%22access%22%3A%22public%22%2C%22envVarPrefix%22%3A%22LIVE%22%7D%5D)

1. **Make your copy.** Choose where Vercel should create the repository in your Git account. Choose a private repository if you plan to keep unpublished files in it.
2. **Protect your workspace.** Set `STUDIO_PASSWORD` to a unique random password of at least 20 characters and save it in a password manager. Confirm both Vercel Blob stores. `DRAFT` is private and `LIVE` holds the public edition.
3. **Open your editor.** When deployment finishes, add `/designer/` to **your own site’s address**. Sign in and choose **Settings → Getting started**. The public demo has its own protected workspace.
4. **Publish your first version.** Replace the sample profile, review the example pages and choose **Publish → Publish entire site** when everything is ready. Open the public address in another tab to check the result.

Studio uses Vercel Functions and Blob. Changes to published content update the page HTML, link previews and sitemap without a new build. Allow a moment for the public version to catch up. For a separate editor protected by Vercel authentication, see [Sync with Vercel](#sync-with-vercel).

## Other ways to get started

| Goal                                                               | Where to start                                   |
| ------------------------------------------------------------------ | ------------------------------------------------ |
| Edit visually and keep drafts across devices                       | [Deploy to Vercel](#deploy-to-vercel)            |
| Host static HTML and maintain MDX in Git without connected storage | [Static edition](#deploy-the-static-mdx-edition) |
| Extend the design system, components or editor                     | [Local development](#run-studio-locally)         |

[Studio guide](docs/studio.md) · [Deployment guide](docs/deployment.md) · [Contributor guide](CONTRIBUTING.md) · [Agent workflows](#local-agent-workflows)

## Studio 2.0

Open `/designer/` and choose **Settings → Getting started** for an optional setup checklist. Customize the example, import a backup or start with a blank profile. Starting over saves a local checkpoint and asks for confirmation.

| Workspace | What you can do                                                                                                                               |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Edit      | Click content on the canvas. Use the block handle to select, reorder, copy or delete multiple blocks. Paste across documents in the same tab. |
| Pages     | Search titles and URLs, rename, duplicate, move and translate entries. Removed items sync privately with your workspace.                      |
| Create    | Add an experience, project, article, custom page, section or component.                                                                       |
| Library   | Browse favorites, recent examples, related components, theme tokens and the embedded Storybook.                                               |
| Settings  | Manage languages, SEO, theme, history, keyboard shortcuts and backups.                                                                        |

In **Edit**, the sun or moon sets the opening mode across languages. For an existing site, select **Publish → Theme only** to release the theme without publishing pending content. For the first release, use **Publish entire site**. Switching modes in **Preview** is temporary. A new default replaces a previous browser preference once. Visitors can then choose their own mode. Set the optional build variable `PROFOLIO_DEFAULT_THEME` to `light` or `dark` for pages without a published theme.

Press **Ctrl/⌘ K** to search for an action, component or page. On mobile, use the magnifying glass. Use the browser Back button to leave a document or overlay. Copy and paste styles between language editions from the appearance panel.

### Projects and work experience

Open **Pages → Portfolio** in Studio to edit a project. Select its title or description to type directly. Use `/` in the body to add blocks. In project properties, choose a linked experience or leave the field empty. Turn on **Show in experience** to add a card to that role. Turning it off keeps the link from the project to the role. Removing a role leaves its projects and their URLs intact.

Review each language before publishing. The local editor saves to the current browser. The connected Studio publishes to the existing Vercel reader without a separate service.

### Homepage highlights

In Studio, open **Pages → Projects → Homepage highlights**. Pick up to three projects per language and drag the handles or use the move buttons. Choose **Apply** to preview the order. The first project also appears in the introduction. The full portfolio keeps its original order. Clear the selection to keep only the link to the collection, or use **Automatic** to follow the first three entries again. Publish the profile to update the whole selection together.

### Save groups and recover pages

Open a block handle, choose **Select blocks**, select consecutive blocks and choose **Group**. The group survives reopening and syncing. Move, duplicate, copy or delete it as a unit. Choose **Ungroup** to separate the blocks without changing the published layout.

Open **Pages → Trash** to restore a removed page, experience, project or article. The synced edition keeps up to 500 entries within the existing private draft size limit. Check the space indicator before uploading large media. Nothing is automatically purged. The browser edition stores the draft locally. Private JSON backups include the trash, while public exports and releases exclude it.

Older browser-only trash can be imported with **Sync with draft** on the original browser and origin. A different deployment hostname cannot read the previous browser storage.

### Custom pages

In **Pages → Custom pages**, start blank or choose a case study, services page or résumé. Edit the content, set the slug and enable inclusion in the next release. A synced deployment serves the page at `/en/pages/your-slug/` with localized HTML, metadata and sitemap entries. Link to it from your content. It stays outside the blog feed. Create translations with the same slug to connect language alternates. The translation action copies text for manual editing.

### Review and publish

From your first release, use **Publish → Choose pages** and select articles, projects, experiences or custom pages in any language. The first selective release for a language creates a neutral Profolio Kit profile. Your unselected content and profile details stay private. Later selections preserve the rest of the existing public version. Use **Publish entire site** for profile details, global settings, layout changes and removals. Review the checklist for SEO, media, language coverage and malformed Markdown links. External links are not fetched.

## Studio and Storybook

Both Vercel options in this README include the visual library and the developer Storybook in one deployment. Leave the root build command on its default. No local setup, additional project or separate Storybook account is required.

| Open                                                                               | Use it to                                                                        |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| **Studio → Library** at `/designer/?lang=en#components`                            | Preview your content, compare themes and insert or reuse blocks.                 |
| **Storybook** in the library header                                                | Inspect the selected example inside Studio. Use ↗ to open it in a separate tab. |
| [Developer Storybook](https://profolio-kit.vercel.app/storybook/) at `/storybook/` | Browse Docs, adjust Controls, change viewport and run accessibility checks.      |

Try the [interactive grid](https://profolio-kit.vercel.app/storybook/?path=/story/profolio-grid-lab--default) or its [documentation](https://profolio-kit.vercel.app/storybook/?path=/docs/profolio-grid-lab--docs). The toolbar includes English, Brazilian Portuguese and Arabic with right-to-left layout.

**What gets published?** Storybook is a public, static catalog built from repository examples. It loads separately from the portfolio. It does not read your Studio workspace. Private components open the catalog home without sending their names or content. Publishing in Studio updates the portfolio. A new deployment rebuilds the technical examples.

### Explore the component library

Every new deployment from the repository root includes **Studio → Library** at `/designer/?lang=en#components`. It loads on demand. Use your own portfolio data, change screen size, compare dark and light themes, preview right-to-left text and inspect properties, accessibility, usage and MDX. Choose **Design** to customize typography, spacing, borders and shadows. Individual controls can be reset.

- Open **Pages** to search by name or URL and edit an article, project or experience. Select the pencil to edit its properties.
- On the homepage, choose **+ → Component library** to insert at that position. Replace a player or project card with **Replace component → Browse components**. Open a native section from its story to edit it in context.
- Use **Save as** in the library or **Save a reusable copy** on a composition. **Link** keeps homepage and card instances synchronized in this language. **Insert copy** creates independent blocks. Inside a document, type `/library` to insert independent MDX content.
- The personal library, hidden content and drafts belong in private backups. Public snapshots contain the visible instances without the library. Review the changes in **Publish** or compare a browser checkpoint in **Version history**.

For custom stories, local development and browser tests, see the [Storybook contributor guide](storybook/README.md). For existing forks and build overrides, see [deployment settings](docs/deployment.md#vercel).

### Write inside a project or article

In the synced portfolio, tap a card or search **Projects** or **Blog** and choose a title. Use the settings button beside the title to change the card or publication details. Type `/` on an empty line or tap **+** to add a heading, list, checklist, quote, image, code block, table, callout, divider or interactive lab. Choose a lab to try grid columns, corner radius or motion duration. Drag a handle or tap it to move, duplicate or delete a block. Preview the document, then select **Done**. Mark new articles for publication when ready.

Press **Ctrl + /** or **Cmd + /** to open actions for the current block. In the slash menu, search by keyword, use the arrow keys and press Enter to choose. Press **Ctrl + Enter** or **Cmd + Enter** to start a paragraph after a block. In a table, Tab moves between cells.

Select **Live preview** from the slash menu to insert a profile, theme, language, layout, button or animation example. Edit its title or switch examples with **Edit**. Set starting values with the controls on the page. Visitors can experiment without changing those values. Use **Remove** to delete the example and **Undo** to restore it.

In the starter, edit the Web Audio heading and label on the homepage. Use **Edit** to customize the artist, player header and the names of the three built-in tracks. Use the arrows to move the demo or **Remove** to hide it. Restore it under **Profile → Web Audio demo**. Type `/audio` on a new line in a project or blog post to insert an independent player.

Use **Editor → Profile** for the introduction, featured image, experience and contact details. Under **Experience**, open a company and choose **Upload icon**. You can also upload icons for individual skills. The editor resizes PNG, JPEG and WebP files up to 12 MB to fit within 192 × 192 pixels. In **Skills**, select a skill to rename it or pick an icon. Use the arrows to reorder skills, or drag them on desktop.

The editor starts with the visible MDX entries in the selected language. Changes sync to the private workspace. Publishing updates the public reader at the existing addresses and leaves the source files in Git untouched. The original static pages remain available as a fallback. Keep confidential material out of the public sources. The complete sync request, including attachments, must fit in 4 MB.

### Search and sharing across languages

In the synced Studio, open **More options → SEO**. Switch languages to edit titles and descriptions together, then choose **Apply**. Empty fields use the profile. **Compare translations** includes custom SEO text from the primary language. Review each translation before publishing.

On Vercel, the synced site uses a single read-only Function to deliver the latest public edition as HTML. The reader only requests the public snapshot. It never reads draft storage. Publishing updates the HTML, social metadata, language links and sitemap without a build. Blob propagation may take up to a minute. Search engines and social networks manage their own caches.

A new Studio post has a permanent address such as `/en/blog/posts/my-article/`. Old `?post=my-article` links redirect there. Keep the same slug across languages to link translations. Changing a slug changes its URL. Source MDX articles retain their original routes. The public reader includes the text before JavaScript runs. Interactive demos and large attachments finish loading in the browser.

Each new project gets a page such as `/en/portfolio/projects/theme-lab/`. In **Projects → Settings**, edit the slug, copy the URL, add an external destination or customize the SEO title and description for that language. A cover provides the social preview image. A translated copy keeps its project ID, so you can localize the slug without losing language links. Changing a slug changes the public URL. Legacy `?project=` links redirect by project ID. Existing MDX examples retain their original paths.

The reader uses Vercel Function and Blob quotas. Static assets remain on the CDN. A local static export does not run the Function.

## Deploy the static MDX edition

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fgui25%2Fprofolio-kit&demo-title=Profolio%20Kit&demo-description=A%20multilingual%20portfolio%20with%20an%20MDX%20blog%20and%20a%20visual%20editor.&demo-url=https%3A%2F%2Fprofolio-kit.vercel.app%2F)

Choose a Git account and name your new repository. Vercel copies the template and deploys the **public website** from the repository root. The first build needs no API keys or database. Already have a copy? [Import that repository](docs/deployment.md#vercel) to keep your edits.

The example introduces Profolio Kit itself. Its **Studio ↗** button opens a static browser editor at `/designer/`. The button disappears when you replace the sample name in your full portfolio. Browser Studio has no write access to your deployed site.

## Sync with Vercel

For a separate Vercel-authenticated Preview instead of a Studio password, use [synced Studio setup](sync/SETUP.md). Sign in with the Vercel CLI, then run `npm run studio:setup -- my-portfolio team_REPLACE_ME --apply` in your copy. Omit `--apply` for an offline check. This creates a dedicated Hobby project, two Blob stores, a protected editor and a static public site. No GitHub App is needed.

Edit profiles and projects in up to 30 languages. Each blog article starts as a private draft. Mark it for publication and choose **Publish → Publish entire site**. The [migration and deployment guide](sync/README.md) covers existing copies and how to point an existing static deployment at the published site.

## Use browser Studio

1. Open `/designer/` on a static build hosted at the domain root. The visual Studio and its component library run in the browser. No cloud account or write endpoint is required.
2. Use **Export** to download a private backup or sanitized public JSON. A browser draft does not update the hosted site. To publish through Studio, use the synced deploy above and restore the backup in **More options**.
3. For the original single-page ZIP editor, choose **Export → Open standalone ZIP editor** or visit `/designer/?standalone=1`. This mode has its own draft and remains available on subpath hosts. Review the standalone ZIP before sharing it.

Select **Include Studio** to also publish the static editor and a public copy of the page data. Open `/designer/` on that domain from any device to start from the published version. Studio checks the published copy on focus, reconnect and every minute while visible. A clean copy follows new publications automatically. If the browser has unpublished changes, Studio keeps them and offers a comparison in **Files**. Back up your draft before choosing **Load published version**. **Keep this draft** preserves your edits locally. Private drafts do not leave the browser. Anyone can edit a local copy. Publishing changes requires access to the Vercel project. Neither ZIP includes private draft history, the full template’s multilingual routes or its MDX blog. Browser Studio cannot push to Git or change a live deployment. To customize the complete site created by the Deploy button, use local Studio or the optional private Studio. Private Studio requires a private repository under your personal GitHub account, a separate protected Vercel project and your own GitHub App.

## Run Studio locally

1. Clone the repository Vercel created for you, or [create your own copy](https://github.com/gui25/profolio-kit/generate) and clone it. Install **Node.js 24** with npm.
2. Optionally, [try the interactive preview](https://gui25.github.io/profolio-kit/) and choose **Save setup**. In a fresh copy, move the downloaded `site.json` to `content/site.json` before starting Studio.
3. From the project folder, run

```sh
npm ci
npm run studio
```

`npm ci` also installs a [local pre-push hook](#protect-your-main-branch) to prevent accidental pushes to `main`.

Open [Studio](http://127.0.0.1:4173/) → [Edit site](http://127.0.0.1:4173/site/). Replace the sample name to switch to a personal profile. Add your role, experience and contact details. Choose a palette under [Themes](http://127.0.0.1:4173/site/#themes), save and select **View local site**.

Review your content in each language. Local saves write to `content/`. When you are ready, [check the build](#publish) and push a feature branch. Open a pull request and merge it into your connected production branch.

## Explore the examples

[Open the interactive guides](https://gui25.github.io/profolio-kit/en/#examples) to edit the profile, move sections, compare language directions and test search metadata. Try the [theme editor](https://profolio-kit.vercel.app/en/portfolio/themes/) and take the result into Studio with **Export JSON**. The blog guides let you resize real cards, navigate a dialog by keyboard and scrub through a 3D interface assembly.

All six guides have localized controls and summaries in 30 languages. The full walkthroughs are in English and Brazilian Portuguese. Playground controls load only on the bundled sample pages.

## Publish

```sh
npm run check
npm run preview
```

Preview the finished portfolio at [localhost](http://127.0.0.1:4174/). Commit your changes, including referenced media. Merge a reviewed pull request into `main` for a [connected Vercel site](docs/deployment.md#vercel), or follow the [GitHub Pages guide](docs/deployment.md#github-pages). For other static hosts, deploy **only `dist/`** at the domain root and [configure the public URL](docs/deployment.md#another-static-host).

**Keep private drafts in a private repository.** Set each unpublished article, project and translation to **Draft** to exclude it from the static build. Hiding a section can leave published pages accessible by URL. Anyone with access to the repository can still read tracked source files and Git history.

### Protect your main branch

Branch rules belong to each repository. After creating your copy, check **Settings → Rules → Rulesets**. Where your plan supports it, require pull requests and block force pushes and deletions on `main`. Keep your production branch connected to Vercel so merges still deploy automatically.

In each local Git clone, `npm ci` or `npm install` runs the [hook installer](scripts/install-main-guard.mjs) automatically. If you already have dependencies installed, run `npm run prepare` after pulling this update. The hook checks every destination in a push and rejects the entire push if it updates or deletes `refs/heads/main`, including force pushes.

The installer skips CI, Vercel and folders without Git metadata. It preserves existing pre-push hooks and custom `core.hooksPath` settings. In those cases, add the check to your existing hook if needed. Local hooks can be bypassed and cannot block GitHub web or API changes. Merging a pull request still triggers your connected deployment.

## Local agent workflows

After `npm ci`, run `npm run agent -- list` to see the [workflow index](AGENTS.md). Codex can read the repository skills in `.agents/skills/`. Claude Code imports the same index through [CLAUDE.md](CLAUDE.md). For any other assistant, attach the matching Markdown file or paste the output of `npm run agent -- show storybook`. Automatic discovery depends on the client.

```sh
npm run agent -- draft blog keyboard-focus
npm run agent -- draft portfolio design-system
npm run agent -- show test
```

Drafts start in English, respect the content schema and never replace an existing file. Edit the placeholder text before publishing. The commands run locally without inference, credentials or extra Vercel resources. Your chosen agent may have its own usage costs.

## Explore the code

| Location                              | Responsibility                                                                 |
| ------------------------------------- | ------------------------------------------------------------------------------ |
| [content](content/)                   | MDX entries, saved profile and uploaded media                                  |
| [src](src/)                           | Typed HTML rendering, localized copy, themes and small browser enhancements    |
| [designer](designer/)                 | Browser-only editor, local drafts and standalone page export                   |
| [studio](studio/)                     | Shared editor, local HTTP server, validation, history and translation adapters |
| [apps/studio](apps/studio/)           | Protected Studio, GitHub authorization and draft workspace                     |
| [packages/storage](packages/storage/) | Workspace and revision contracts                                               |
| [sync](sync/)                         | Publication, public HTML and protected editor packaging                        |
| [storybook](storybook/)               | Technical catalog, component examples and checks                               |
| [scripts](scripts/)                   | Static build, branding and deployment                                          |
| [tests](tests/)                       | Accessibility, localized metadata, MDX, Studio, media and publishing checks    |
| [showcase](showcase/)                 | Separate template demonstration, excluded from portfolio builds                |

The template uses strict TypeScript, Preact for the editor, esbuild, Zod, Sharp and MDX. Local editing requires no account or hosted database. See [Contributing](CONTRIBUTING.md) for development and verification.

## Languages

English · [Português](https://gui25.github.io/profolio-kit/pt-BR/) · [Español](https://gui25.github.io/profolio-kit/es/) · Français · Deutsch · Italiano · Nederlands · Svenska · Dansk · Suomi · Norsk bokmål · Polski · Čeština · Română · Українська · Русский · Türkçe · العربية · فارسی · עברית · हिन्दी · বাংলা · 简体中文 · 繁體中文 · 日本語 · 한국어 · Bahasa Indonesia · Bahasa Melayu · ไทย · Tiếng Việt

## Credits

Template created by [Guilherme Bernardo Silva](https://github.com/gui25). [MIT](LICENSE) covers the project code. Third-party fonts and marks have [their own terms](docs/credits.md).
