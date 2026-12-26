import { mountPage } from './main.ts';
import { mountFilter } from './filter.ts';

mountPage(false);
if (document.getElementById('results')) mountFilter(document, window);
