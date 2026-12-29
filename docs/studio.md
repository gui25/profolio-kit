# Profolio Studio

Studio is the free visual editor included with Profolio Kit. You can publish a personal portfolio without setting up your own server or installing developer tools.

## Edit in your browser

1. Follow the [Vercel setup guide](../README.md#deploy-to-vercel). Open `/designer/` on **your own site** and sign in.
2. Select your name on the page and type your own. Open **Pages** to edit a project. Type `/` to insert an image or another block.
3. Use **Homepage highlights** to choose and reorder up to three featured projects. The first appears next to your introduction.
4. Check the mobile layout and preview your site. Review all pages before using **Publish entire site**. Saving a draft and publishing are separate actions.

[See Studio on desktop and mobile](https://gui25.github.io/profolio-kit/preview/designer/?lang=en) · [Try the example portfolio](https://profolio-kit.vercel.app/en/)

## Work with local files

The following instructions cover the local editing workflow. Use `npm run studio` with Node.js 24. Open the loopback address shown in the terminal. The default port is 4173. Choose another with `npm run studio -- --port 4180`.

## Edit a profile

The untouched example identifies Profolio Kit as a software template. Set your name to switch to a personal profile, then replace the sample job title, introduction, experience and biography in the languages you use. Add a start month to show a date range. Add an email address or professional link to enable contact actions. The hosted example bar is excluded from portfolio builds.

**Edit site** opens the profile, section order, experience, education, spoken languages, contact links, icons, technology list, example player, interface text and SEO. The interface and content languages are independent. Use the switches to hide sections. The latest visible project is featured beside your introduction.

Choose **Themes** to preview sections in narrow and wide layouts. Each palette has light and dark values. Export a theme before experimenting. Check foregrounds on actual surfaces and photos in addition to the contrast indicator. The default social card is rebuilt from your name, English role and theme. You can replace it or supply a different sharing image for a locale.

The résumé action opens a print layout until you supply a résumé link or upload a PDF in that language. You can save a PDF from the browser print dialog. Review print breaks after editing experience.

## Browse a collection

The homepage shows the first three visible entries in each collection. Reorder experience in Studio to choose which roles appear first. Projects and blog posts use descending publication dates. The print layout retains every role.

**View more** opens the full experience, portfolio or blog in the current language, even when the collection has three or fewer entries. The list supports text search and filters by technology or tag. Each page stays readable without JavaScript. Empty and hidden sections have no listing route.

In the site preview, choose a list from the section selector or follow **View more**. The preview uses your current theme, content language and icons. Customize the links and search labels in **Sections**. Save the site and rebuild to publish those changes.

## Write a case study or article

Open **New content**. Choose a collection, set the title, slug, summary, date, cover and tags, then write below the form. Keep the slug identical across translations. Use `/` on an empty block to insert content, `Ctrl/Cmd+B` for bold, `Ctrl/Cmd+I` for italic and `Ctrl/Cmd+S` to save. Use the block movement buttons as a keyboard alternative to dragging.

The MDX tab supports Markdown, GitHub-flavored tables, highlighted code and these standalone components.

```mdx
## Try the design

<GridLab />

<ButtonLab />

<MotionLab />

<Callout>Use Tab to check the focus order.</Callout>
```

The controlled MDX compiler rejects imports, arbitrary JSX and executable expressions. The [component registry](../src/publishing/mdx.ts) and [browser behaviors](../src/ui/labs.ts) define the supported set.

- **Draft** stays out of the site.
- **Example** appears until the first published entry in its collection. The interactive player belongs to the project examples.
- **Published** appears on the next build. Save locally before deploying.

The six example pages include live controls, localized summaries and headings in 30 languages. Their long-form MDX guides are available in English and Brazilian Portuguese. Other locales show the English body with a language label until you supply a translation. The card language is tracked separately from the source so Studio always edits the correct file.

Choose a palette in the public theme guide, then use **Export JSON**. Open **Themes** in your local Studio and import `profolio-theme.json`. Both tools share token names, dimension limits and validation. Changes to other examples are temporary.

A missing translation of a published article keeps the original language and canonical URL. Translated entries get their own metadata. The sitemap lists published originals and their published translations.

## Translate

English is the default source. To write in Brazilian Portuguese instead, start with `STUDIO_SOURCE_LOCALE=pt-BR npm run studio` in a POSIX shell. Choose the same content language in the editor. Set this before starting a new translation workflow. The source must match one of the [included locale IDs](../src/content/).

Save the source version and open **Translations**. Supported language pairs use the browser's Translator API. On the first run a browser may require a download and a click. Keep the tab open. Check any pending pairs, translate them manually if needed and review role names and SEO before publishing. Manually changed fields stay protected until explicitly reset. The article body is a single override. The translator preserves code, components and URLs.

Optional adapters are off by default. `STUDIO_TRANSLATOR=ollama` uses a local TranslateGemma service. `STUDIO_TRANSLATOR=azure-f0` reads `STUDIO_AZURE_KEY` and optionally `STUDIO_AZURE_REGION` on the server. The Azure adapter requires separate consent in Studio. Check your own provider plan and never commit keys.

## Keep your work

Your first site save writes `content/site.json`. Entries live under `content/{blog,portfolio}/<locale>/`. Commit referenced files in `content/media/`. Keep a separate backup of the ignored `.studio/` directory for revision history, trash and translation fingerprints. Deleting an entry moves its saved version to the local trash. Restore it before reusing the same slug. Rebuilding replaces `dist/`.
