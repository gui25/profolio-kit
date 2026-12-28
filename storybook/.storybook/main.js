export default {
  managerHead: (head) => head + '<meta name="robots" content="noindex,nofollow">',
  previewHead: (head) => head + '<meta name="robots" content="noindex,nofollow">',
  framework: '@storybook/html-vite',
  stories: ['../generated/csf/*.stories.js'],
  staticDirs: ['../generated/site'],
  addons: ['@storybook/addon-docs', '@storybook/addon-a11y'],
  core: { disableTelemetry: true },
};
