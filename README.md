<p align="center">
  <a href="https://gui25.github.io/profolio-kit/"><img src="docs/cover.svg" width="100%" alt="Profolio Kit. Your professional portfolio with a local visual editor and 30 languages."></a>
</p>

<h1 align="center">Profolio Kit</h1>

<p align="center">
  Edit a multilingual portfolio locally or in a private Studio on Vercel. Publish static files anywhere.
</p>

<p align="center">
  <strong><a href="https://gui25.github.io/profolio-kit/">Try your name and colors</a></strong> ·
  <a href="https://gui25.github.io/profolio-kit/preview/en/">Explore the example portfolio</a> ·
  <strong><a href="https://github.com/gui25/profolio-kit/generate">Use this template</a></strong>
</p>

<p align="center">
  <a href="https://github.com/gui25/profolio-kit/actions/workflows/ci.yml"><img src="https://github.com/gui25/profolio-kit/actions/workflows/ci.yml/badge.svg" alt="Build and tests"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-292929" alt="MIT license"></a>
  <a href="https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fgui25%2Fprofolio-kit"><img alt="Deploy to Vercel" src="https://vercel.com/button" height="22"></a>
</p>

Write a case study, tune the typography or switch languages without opening a component. Studio saves your work as JSON, Markdown with components, and media files. The build outputs HTML for each route. Your visitors never load Studio.

## Explore the examples

[Open the interactive guides](https://gui25.github.io/profolio-kit/en/#examples) to edit the profile, move sections, compare language directions and test search metadata. Try the [theme editor](https://gui25.github.io/profolio-kit/preview/en/portfolio/themes/) and take the result into Studio with **Export JSON**. The blog guides let you resize real cards, navigate a dialog by keyboard and scrub through a 3D interface assembly.

All six guides have localized controls and summaries in 30 languages. The full walkthroughs are in English and Brazilian Portuguese. Playground controls load only on the bundled sample pages.

## Choose where to edit

| Mode                     | Where changes live                         | Setup                                         |
| ------------------------ | ------------------------------------------ | --------------------------------------------- |
| Local Studio             | Files on your computer                     | Follow the steps below                        |
| Private Studio on Vercel | A draft branch of your private GitHub copy | [Set up online editing](docs/cloud-studio.md) |

Both modes share the editor, validation, live previews and public renderer. Online editing requires a personal private GitHub copy, two Vercel projects and your own GitHub App. The deploy button above creates the visitor site only.

## Start with your own work

1. [Create a repository](https://github.com/gui25/profolio-kit/generate) and clone **your copy**. Use **Node.js 24** and npm.
2. Optional — try the [live editor sample](https://gui25.github.io/profolio-kit/). Choose **Save setup**. Move the downloaded `site.json` to `content/site.json` in a fresh copy before you start Studio.
3. From the project folder, run

```sh
npm ci
npm run studio
```

Open [Studio](http://127.0.0.1:4173/) → [Edit site](http://127.0.0.1:4173/site/). Change the name, role, email and experience. Choose a palette under [Themes](http://127.0.0.1:4173/site/#themes). Save, then select **View local site**.

> The example portfolio introduces Profolio Kit itself. In Studio, replace the sample name, role, introduction, experience and bio. Add your contact details, languages and education. Review each language before publishing.

## What you can make

| Area                    | How it works                                                                                                                                                               |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Professional profile    | Reorder sections, add roles, list tools, change icons and feature your latest project.                                                                                     |
| Résumé                  | Print the localized profile or attach a custom PDF for each language.                                                                                                      |
| Portfolio and blog      | Create entries with the block editor or write MDX. The first published entry replaces that collection’s examples.                                                          |
| Design                  | Start with eight palettes. Edit light and dark tokens, contrast, spacing, radius, type scale and page width.                                                               |
| International audiences | 30 localized profiles, Studio interfaces and demo pages, including right-to-left layouts. Translate content on your device where supported, then refine individual fields. |
| Search and sharing      | Static HTML, canonical URLs, alternate languages, JSON-LD, sitemap, social cards and custom metadata.                                                                      |

The [Studio guide](docs/studio.md) covers translation, keyboard controls, reusable components and backups. The [deployment guide](docs/deployment.md) covers hosting, custom domains and project paths.

## Publish

```sh
npm run check
npm run preview
```

Preview the finished portfolio at [localhost](http://127.0.0.1:4174/). Deploy **only `dist/`** to a static host at the domain root. Set `SITE_ORIGIN` to your public HTTPS origin for search and social links. Vercel supplies the production hostname automatically. See [GitHub Pages](docs/deployment.md#github-pages) for the included project-site workflow.

**Keep private drafts in a private repository.** Drafts stay out of the static build. Anyone with access to the repository can still read tracked source files and Git history.

## Explore the code

| Location                              | Responsibility                                                                 |
| ------------------------------------- | ------------------------------------------------------------------------------ |
| [content](content/)                   | MDX entries, saved profile and uploaded media                                  |
| [src](src/)                           | Typed HTML rendering, localized copy, themes and small browser enhancements    |
| [studio](studio/)                     | Shared editor, local HTTP server, validation, history and translation adapters |
| [apps/studio](apps/studio/)           | Protected Studio, GitHub authorization and draft workspace                     |
| [packages/storage](packages/storage/) | Workspace and revision contracts                                               |
| [scripts](scripts/)                   | Static build, branding and deployment                                          |
| [tests](tests/)                       | Accessibility, localized metadata, MDX, Studio, media and publishing checks    |
| [showcase](showcase/)                 | Separate template demonstration, excluded from portfolio builds                |

The template uses strict TypeScript, Preact for the editor, esbuild, Zod, Sharp and MDX. It needs no hosted database or editor account. See [Contributing](CONTRIBUTING.md) for development and verification.

## Languages

English · [Português](https://gui25.github.io/profolio-kit/pt-BR/) · [Español](https://gui25.github.io/profolio-kit/es/) · Français · Deutsch · Italiano · Nederlands · Svenska · Dansk · Suomi · Norsk bokmål · Polski · Čeština · Română · Українська · Русский · Türkçe · العربية · فارسی · עברית · हिन्दी · বাংলা · 简体中文 · 繁體中文 · 日本語 · 한국어 · Bahasa Indonesia · Bahasa Melayu · ไทย · Tiếng Việt

## Credits

Template created by [Guilherme Bernardo Silva](https://github.com/gui25). [MIT](LICENSE) covers the project code. Third-party fonts and marks have [their own terms](docs/credits.md).
