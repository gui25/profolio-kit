# Profolio component catalog

This HTML/Vite Storybook uses the same registry, native page renderer and interactive blocks as Studio. It uses local public examples. There is no connection to a draft workspace, account or Blob store.

## Local setup

Run from the repository root with Node 22.18+ and npm.

```sh
npm ci
npm run build
npm --prefix storybook ci
npm --prefix storybook start
```

Open http://localhost:6006. No credentials are needed. The preparation script copies public CSS, fonts, sample covers, example source panels, scriptless page fixtures and preview data into the ignored `generated/site` folder. The catalog does not include Studio forms, private storage or write endpoints. Host static output at an origin root if sharing internally.

## Explore and extend

- Select a story or its Docs page. The toolbar switches between light and dark themes, English, Brazilian Portuguese and Arabic with right-to-left layout.
- Use Controls to edit fields and simulate hover, focus, loading, empty, disabled and error states. Use the viewport toolbar to change dimensions. The Accessibility panel is available for manual review.
- Add components and variants to `sync/stories.js`. Each unique lowercase ID generates a CSF module with arguments, controls and documentation. Re-run the preparation step after changing the registry. Rebuild the portfolio first after editing site templates or CSS.
- The runtime mounts each specimen in its own script-restricted frame. It imports only the built local renderer and uses the same content and token logic as Studio.

## Static checks

```sh
npm --prefix storybook run build
(cd storybook && npx playwright install chromium)
npm --prefix storybook test
```

Set `CHROMIUM_PATH` to use an installed Chromium executable. The test checks every story and Docs entry in the built index. Browser checks cover the grid slider with keyboard input, disabled controls, light mode, Arabic direction, and an axe audit of the rendered grid markup in an isolated test tab.

The grid regression check stores a grayscale reference at 32 × 16 pixels. The mean absolute difference must remain at or below three intensity levels. Inspect `storybook/test-results/grid.png` at full resolution after a failure. For an intentional visual change, run `UPDATE_STORIES=1 npm --prefix storybook test` and review the updated `grid.reference.txt` before committing it.
