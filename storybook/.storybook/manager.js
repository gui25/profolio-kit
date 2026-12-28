import { addons } from 'storybook/manager-api';
import { create } from 'storybook/theming/create';

const globals = new URLSearchParams(location.search).get('globals') || '';
const light =
  globals.includes('theme:light') ||
  (!globals.includes('theme:dark') && matchMedia('(prefers-color-scheme: light)').matches);
addons.setConfig({
  theme: create({
    base: light ? 'light' : 'dark',
    brandTitle: 'Profolio Kit',
    brandUrl: location.pathname.startsWith('/storybook/') ? '/designer/#components' : './',
    brandTarget: '_self',
    appBg: light ? '#f7f7f8' : '#111113',
    appContentBg: light ? '#ffffff' : '#18181b',
    appBorderRadius: 8,
    colorSecondary: light ? '#5443c9' : '#b7aaff',
    fontBase: 'Inter, system-ui, sans-serif',
  }),
});
