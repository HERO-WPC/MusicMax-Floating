# MusicMax Floating

Browser extension (Chrome MV3, Firefox package) that adds lyrics to the Spotify web player and
shows them in a compact Document Picture-in-Picture window. Plain JavaScript, no build step.

- **Before changing behavior:** read `DECISIONS.md`. Most bugs here came from a new rule colliding with an old one.
- **After a change:** update `CHANGELOG.md`, and `DECISIONS.md` if a decision was made.
- `npm test` runs the tests. `npm run package` tests, then builds
  `dist/musicmax-floating-<version>.zip` and `-firefox.zip`.
- Tests don't cover the on-page code in `content/`: test that live in the browser.
- The floating window only renders state from `content/main.js`; keep its pure helpers in
  `content/pip-state.js` so they can be tested without a browser.
- The page view, card and floating window share the display rows from
  `content/lyrics-state.js`; do not render raw `result.lines` in one surface and add the
  intro-break row in another.
- The user interface is Simplified Chinese. Provider ids stay in English internally; map
  them with `SGL.sourceName()` for display.
- `content/main.js` runs code at load: declare `let`/`const` state near the top of the file, or startup can crash (a function can run before a variable declared lower down exists).
- All knowledge of Spotify's page lives in `content/spotify.js`.
- Store uploads need a higher version number each time, even after a deleted upload.
- `popup/news.js`: change `id` and `items` (and the optional `intro` line) to announce a release; bug-fix releases leave it alone.
