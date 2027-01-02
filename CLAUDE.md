# MusicMax Floating

Browser extension (Chrome MV3, Firefox package) that adds lyrics to the Spotify web player.
The floating window is an optional Tauri 2 native companion (transparent, frameless,
always-on-top) with Document Picture-in-Picture as the fallback. The extension itself is
plain JavaScript with no build step; the optional native companion has its own Rust/Cargo build.

- **Before changing behavior:** read `DECISIONS.md`. Most bugs here came from a new rule colliding with an old one.
- **After a change:** update `CHANGELOG.md`, and `DECISIONS.md` if a decision was made.
- `npm test` runs the tests. `npm run package` tests, then builds
  `dist/musicmax-floating-<version>.zip` and `-firefox.zip`.
- `npm run native:build` and `npm run native:install` build/install the optional native host;
  see `native/README.md`. The extension package does not contain the native binary.
- Tests don't cover the on-page code in `content/`: test that live in the browser.
- The floating window only renders state from `content/main.js`; keep its pure helpers in
  `content/pip-state.js` and its browser/native view snapshot in `content/pip.js`. The native
  UI must never query lyrics, read Spotify or run its own lyric clock.
- `content/native-window.js` and `background/native.js` are the Native Messaging bridge.
  The host name is `com.musicmax.floating`; `scripts/install-native.mjs` writes the host
  manifest and installs the binary. If the host is missing, Document PiP is the fallback.
- The browser PiP and native window share `lineWindow`/`slotModel` and `pip.snapshot()`; do
  not give one surface its own intro-row or slot logic.
- The native window defaults to the transparent minimal overlay (`nativeMinimal`); its
  `nativeLineCount` setting chooses 1/3/5/7 synced rows around the current line (default 1,
  just the current lyric and translation). The full card is a settings toggle. Manual
  size/position is saved in the native app config's `window.json`. The browser PiP fallback
  remains card-only and uses the 1-or-3-line `pipShowNeighbors` toggle.
- At 80px high or less, minimal native windows hide the current translation and keep the
  original on one line with ellipsis; the existing compact rule still hides neighbour rows
  below 190px.
- On Hyprland, the compositor's own border/shadow/blur need a documented window rule for the
  `Musicmax-floating` class; the repo documents it but does not edit compositor configs. The
  current KoolDots Lua setup has that rule. See `native/README.md`.
- Native source is `native/` (Rust/Tauri); GTK dialog/type-hint and X11 selection are in
  `native/src/main.rs`. On Linux, X11/XWayland is used when `DISPLAY` is set.
- The page view, card and floating window share the display rows from
  `content/lyrics-state.js`; do not render raw `result.lines` in one surface and add the
  intro-break row in another.
- Automatic lookup fetches one candidate per source; `rank` prefers synced LRCLIB versions
  on equal scores and closer durations. Bump `CACHE_SELECTION` in `background/lookup.js` when
  that selection logic changes. The cache marker (`cacheSelection(version)`) also includes
  `manifest.json`'s version, and plain/not-found results also expire after 3 days; release
  or bump the version when lookup behavior changes so cached results from the previous
  algorithm are rechecked while synced lyrics and manual picks stay usable.
- Title/artist matching folds Traditional Chinese to Simplified through
  `background/hanzi.js` (OpenCC's t2s table). LRCLIB automatic lookups and manual queries
  try both the original and folded forms; `trackKey()` keeps the unfolded text so existing
  caches and manual picks remain valid.
- Both title and artist must match for an automatic result (`matchesTrack()`); the close
  duration bonus only applies after both match. Cached found results are checked against the
  playing title/artist before being shown, so a wrong match saved by an older ranking is
  re-queried; manual picks are exempt.
- The user interface is Simplified Chinese. Provider ids stay in English internally; map
  them with `SGL.sourceName()` for display.
- `content/main.js` runs code at load: declare `let`/`const` state near the top of the file, or startup can crash (a function can run before a variable declared lower down exists).
- All knowledge of Spotify's page lives in `content/spotify.js`.
- Store uploads need a higher version number each time, even after a deleted upload.
- `popup/news.js`: change `id` and `items` (and the optional `intro` line) to announce a release; bug-fix releases leave it alone.
