import { mountPage } from './main.ts';
import { mountFilter } from './filter.ts';

mountPage(false);
const sync = mountFilter(document);
window.addEventListener('pageshow', sync);
