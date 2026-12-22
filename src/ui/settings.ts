export const preferences = {
  read(key: string) {
    try {
      return localStorage.getItem(
        'profolio:' +
          (typeof document === 'undefined' ? '/' : document.documentElement.dataset.root || '/') +
          key,
      );
    } catch {
      return null;
    }
  },
  save(key: string, value: string) {
    try {
      localStorage.setItem(
        'profolio:' +
          (typeof document === 'undefined' ? '/' : document.documentElement.dataset.root || '/') +
          key,
        value,
      );
    } catch {
      /* Preferences are optional in private browsing. */
    }
  },
};
