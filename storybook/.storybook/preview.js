export default {
  initialGlobals: { theme: 'dark', language: 'en' },
  globalTypes: {
    theme: { toolbar: { icon: 'contrast', items: ['dark', 'light'], dynamicTitle: true } },
    language: { toolbar: { icon: 'globe', items: ['en', 'pt-BR', 'ar'], dynamicTitle: true } },
  },
  parameters: {
    layout: 'fullscreen',
    controls: { expanded: true },
    options: {
      storySort: {
        order: [
          'Foundations',
          'Elements',
          'Components',
          'Sections',
          'Interactive',
          'Content',
          'Templates',
        ],
      },
    },
  },
};
