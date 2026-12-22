import { collectionMetadata, metadata } from './meta.ts';
import { entryMetadata } from './publishing/metadata.ts';
import { themeCss } from './site/theme.ts';
import { renderBody, type PageContext } from './layout.ts';
import type { DocumentEntry } from './publishing/content.ts';
export function page(
  context: PageContext,
  waveforms: string[] = [],
  documents: DocumentEntry[] = [],
) {
  const { locale, locales, boot, detail, collection } = context;
  const { id, rtl, site } = locale;
  return `<!doctype html>
    <html data-root="/" data-theme="${site.theme.initial}" lang="${id}" dir="${rtl ? 'rtl' : 'ltr'}">
    <head>
     <meta charset="utf-8">
     <meta name="viewport" content="width=device-width,initial-scale=1">
     ${collection ? collectionMetadata(locale, locales, collection, context.shelf) : detail ? entryMetadata(locale, detail.entry, documents) : metadata(locale, locales)}
     <meta name="theme-color" content="${site.theme[site.theme.initial].bg}">
     <link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48">
     ${site.favicon ? '' : '<link rel="icon" href="/mark.svg" sizes="any" type="image/svg+xml">'}
     <link rel="apple-touch-icon" href="/apple-touch-icon.png">
     <link rel="manifest" href="/site.webmanifest">
     <script>${boot}</script>
     <link rel="preload" as="font" type="font/woff2" href="/fonts/inter.woff2" crossorigin>
     <link rel="stylesheet" href="/style.css">
     ${collection ? '<link rel="stylesheet" href="/listing.css">' : detail ? '<link rel="stylesheet" href="/reader.css">' : ''}

     ${detail?.workshop ? '<link rel="stylesheet" href="/workshop.css">' : ''}
     <style>${themeCss(site.theme)}</style>
     <script src="/${collection ? 'listing' : detail ? 'reader' : 'app'}.js" defer></script>
     ${detail?.workshop ? '<script src="/workshop.js" defer></script>' : ''}
     <noscript><style>[data-print],.demo-tools,.utilities,.code-tag,.transport,.wire,.cursor-demo,[data-copy]{display:none!important}.header-inner{display:flex}.wide-nav{display:flex;flex-wrap:wrap;gap:1rem}.wide-nav a{font-size:.875rem}@media(max-width:795px){.wide-nav{display:none}}</style></noscript>
    </head>
    <body id="home" ${detail || collection ? 'class="detail-page"' : ''}>
     ${renderBody(context, waveforms)}
    </body></html>`;
}
