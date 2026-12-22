# Contributing to Profolio Kit

Use Node.js 24 and the checked-in npm lockfile. Keep changes small enough to review in one sitting.

1. Run `npm ci` and `npm run studio` for local authoring. For the public site, use `npm run build` followed by `npm run preview`.
2. For template demo changes, use `npm run showcase` then `npm run preview -- --showcase`.
3. Run `npm run format` and `npm run check`. Add a regression test for a bug fix.
4. For UI changes, check small and large screens, keyboard navigation, visible focus, reduced motion, light and dark modes, long names, and a right-to-left locale.

## Project boundaries

- Keep rendering deterministic and file-based. Visitor code cannot depend on a running editor.
- Keep secrets and translation services on the server. Never send draft text to an external provider by default.
- Keep binary assets optimized and document their source. Use fictional data in screenshots and test fixtures.
- User-facing strings belong in the corresponding locale files under `src/content`, `studio/i18n` or `showcase/locales`. Use English for technical documentation, code and comments.

Describe the user-visible effect of a change and the checks you ran. Do not include credentials, private résumés or client work in issues or pull requests.
