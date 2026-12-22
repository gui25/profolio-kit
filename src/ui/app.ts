import { mountPage } from './main.ts';
import { mountDemo } from '../visual/controller.ts';
mountPage(true);
if (document.querySelector('.demo')) mountDemo();
