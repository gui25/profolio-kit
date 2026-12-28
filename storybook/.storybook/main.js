export default {
  framework: '@storybook/html-vite',
  stories: ['../generated/csf/*.stories.js'],
  staticDirs: ['../generated/site'],
  addons: ['@storybook/addon-docs', '@storybook/addon-a11y'],
  core: { disableTelemetry: true },
};
