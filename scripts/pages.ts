import { checkPages } from './check-pages.ts';
import { stagePortfolio, versionPageAssets } from './publication.ts';
const target = process.env.PAGES_URL;
if (!target) throw Error('PAGES_URL is required.');
if (process.env.PAGES_MODE === 'showcase') await import('../showcase/build.ts');
else if (process.env.PAGES_MODE === 'portfolio') await stagePortfolio(target);
else throw Error('Choose either portfolio or showcase for PAGES_MODE.');

await versionPageAssets('_site', target);
await checkPages(target);
