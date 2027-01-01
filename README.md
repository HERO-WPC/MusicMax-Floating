<div align="center">

<img src="icons/icon128.png" alt="MusicMax Floating" width="96" height="96">

<h1>MusicMax Floating</h1>

<p><b>Synced lyrics for the songs Spotify Web is missing, plus a compact floating window.</b><br>
A simplified, non-commercial fork of <a href="https://github.com/Allouche-Adam/MusicMax">Allouche-Adam/MusicMax</a>.<br>
Version 0.1.0 · based on MusicMax 3.7.0 (commit <code>b254faa</code>).</p>

</div>

> [!NOTE]
> MusicMax Floating is an unofficial, simplified fork. It is not affiliated with or endorsed
> by Spotify or by the upstream MusicMax author. The upstream PolyForm Noncommercial
> license and attribution continue to apply.

## What it does

MusicMax Floating keeps the parts of MusicMax that find, time and translate missing Spotify
lyrics, and replaces the old pop-out with a small dark Document Picture-in-Picture window.

- Finds lyrics for the song playing on Spotify Web.
- Searches LRCLIB automatically, with optional Genius and NetEase fallback after you grant
  their optional site permissions.
- Keeps manual “Wrong lyrics?” search, hand-picked lyrics and the saved-lyrics cache.
- Follows play, pause and seeks using Spotify's position text.
- Shows a translation under each line using Chrome/Edge's built-in on-device translator.
- Shows the current line and its translation in a compact floating window, with the previous
  and next lines as subdued context, plus source and elapsed/total time.
- Keeps the in-page lyrics view (inside Spotify's Now Playing view, with an overlay fallback)
  and the sidebar lyric card for songs Spotify itself has no lyrics for.
- Keeps the debug log and the popup's saved-lyrics statistics.

Removed in 0.1: ambient light, karaoke fill, romanization, sparkle effects, lyric image
sharing, fullscreen lyrics and the old “Always use MusicMax lyrics” override. Their settings,
styles and helper modules were removed with them.

## Requirements

- **Chromium browser:** Microsoft Edge or Chrome, current stable. The floating window and
  translation use Document Picture-in-Picture and the built-in Translator API.
- **Firefox:** the package still builds with the upstream Firefox manifest, but translation
  and the floating window are Chromium-only. The in-page lyrics source, search, cache and
  timing work the same way.
- **Spotify:** only the web player at [open.spotify.com](https://open.spotify.com). The
  desktop Spotify app is not supported.

## Install from source

```sh
git clone <your-fork-url> MusicMax-Floating
cd MusicMax-Floating
npm install
npm test
npm run package
```

Then load the extension:

1. Open `edge://extensions` (or `chrome://extensions`) and enable **Developer mode**.
2. Choose **Load unpacked** and select this repository directory.
3. Reload [open.spotify.com](https://open.spotify.com).

`npm run package` creates:

- `dist/musicmax-floating-0.1.0.zip` — Chromium
- `dist/musicmax-floating-0.1.0-firefox.zip` — Firefox

## Use

1. Play a song on Spotify Web.
2. If Spotify has no lyrics, its mic button lights up. Click it, or press <kbd>L</kbd>, to
   open MusicMax's lyrics view.
3. Press <kbd>P</kbd>, or use the button next to Spotify's mic, to open or close the floating
   window. <kbd>Esc</kbd> closes it, and pressing <kbd>P</kbd> inside the floating window also
   closes it.
4. Open settings with the gear in the lyrics view, the MusicMax toolbar icon, or the gear in
   the floating window. The gear from the floating window opens the toolbar popup.

| Shortcut | Action |
| :---: | --- |
| <kbd>L</kbd> | Open/close the in-page lyrics |
| <kbd>P</kbd> | Open/close the floating window |
| <kbd>Esc</kbd> | Close the floating window or the in-page lyrics |
| Click a synced line | Jump the song there |

Shortcuts are ignored while typing in Spotify's search box, the settings panel or the manual
lyrics search.

### Floating window

- Document Picture-in-Picture is created by the browser. The browser owns always-on-top,
  dragging and resizing; MusicMax does not add a second native window system, Tauri, Rust or
  Native Messaging.
- The window receives the already-computed lyric lines, active index, translation, source
  and playback progress from `content/main.js`. It does not query Spotify, parse LRC or run a
  second playback clock.
- Synced lyrics show previous/current/next. Untimed lyrics show a plain text list instead of
  faking a highlight.
- Clicking a line seeks to it when the source has timing. Spotify's own mirrored lines can be
  clicked to jump in Spotify.
- The background opacity, text size and previous/next visibility are saved in settings.
- **Browser limits:** this is not a native Wayland window. True OS-level mouse click-through,
  fixed Hyprland placement, a controllable window class and arbitrary window rules are not
  promised. Those would need a separate native-desktop design.

## Lyrics sources and privacy

Songs are looked up on **[LRCLIB](https://lrclib.net)**, an open, community-run lyrics
database with a public API.

**Genius** and **NetEase** are off by default and require optional host permissions. When
enabled, they are tried when LRCLIB has nothing, appear in manual search, and can supply
synced lyrics.

The extension sends only the **song title, artist and length** to the lyrics service, plus
the cover image address to pick colors. No account, no tracking and no analytics. Translations
run on your computer through Chrome/Edge's built-in translator. Settings, saved lyrics and the
debug log stay in extension storage. Full policy: [store/privacy-policy.md](store/privacy-policy.md).

## Tests

```sh
npm test             # Node unit and regression tests (Node 22+)
npm run test:live    # real lookups against LRCLIB, Genius and NetEase
npm run e2e:login    # once: sign in to Spotify in a test browser profile (Brave)
npm run e2e:play -- <track>
npm run icons        # redraw icons/*.png
npm run package      # test, then build both zips
```

The Node suite covers the lookup, matching, LRC, cache, translation helpers, settings,
packaging and the floating-window's pure state helpers. Spotify's DOM and the Document
Picture-in-Picture window still need a live browser check. The checklist used for 0.1 is in
[docs/browser-check.md](docs/browser-check.md).

## Project layout

| Path | Purpose |
| --- | --- |
| `manifest.json` | Extension manifest (MV3) |
| `background/index.js` | Service worker: message handlers and wiring |
| `background/lookup.js` | Source queries, result choice and trace |
| `background/sources/*.js` | LRCLIB, optional Genius and optional NetEase |
| `background/match.js` | Title cleanup, matching and ranking |
| `background/lrc.js` | LRC and plain-text parsing |
| `background/cache.js` | Saved lyrics (LRU, expiry, hand-picked) |
| `background/color.js` | Cover-derived colors |
| `background/log.js`, `http.js` | Debug log and fetch with timeout/retry |
| `content/spotify.js` | Reads Spotify's page; the file to fix when Spotify changes |
| `content/main.js` | Track changes, loading, views, translate and state for the floating window |
| `content/sync.js` | Playback clock and current-line lookup |
| `content/lang.js` | Language detection and Chrome/Edge translation |
| `content/lyrics.js` | Lyric lines for the page view and sidebar card |
| `content/view.js`, `card.js`, `picker.js` | Page view, sidebar card and manual lyric search |
| `content/pip.js` | Floating window creation, rendering and lifecycle |
| `content/pip-state.js` | Pure floating-window helpers (window slice, clock, progress) |
| `content/spotify-lyrics.js` | Translation and active-line mirroring for Spotify's own lyrics |
| `content/settings.js`, `content.css`, `settings.css` | Settings and styles |
| `content/core.js` | Shared helpers, logging and page-level notices |
| `popup/` | Toolbar popup |
| `welcome/` | Post-install page and “How to use” |
| `docs/` | Audit, baseline and manual browser checklist |
| `tests/` | Node tests |
| `scripts/` | Icon drawing and packaging |
| `store/` | Privacy policy and store notes (not shipped) |

## If Spotify changes

Spotify DOM changes are isolated in `content/spotify.js`. It relies on `data-testid`
attributes including `now-playing-widget-v2`, `context-item-link`,
`now-playing-widget-v2-byline`, `lyrics-button`, `playback-position`, `playback-duration`,
`progress-bar`, `global-nav-bar`, `now-playing-bar` and `cover-art-button`. Older selector
names are kept where they still matter. `npm run e2e:play` reports missing page elements.

## License and credit

MusicMax Floating is based on [Allouche-Adam/MusicMax](https://github.com/Allouche-Adam/MusicMax)
at version 3.7.0, commit `b254faa`. Upstream license: **PolyForm Noncommercial 1.0.0**.
You may use, change and share it for non-commercial purposes with credit. Commercial use
requires a separate license from the upstream owner — see [LICENSE](LICENSE) and
[CONTRIBUTING.md](CONTRIBUTING.md). The upstream copyright and license notice must be kept.

Spotify is a trademark of Spotify AB. MusicMax Floating is not affiliated with or endorsed by
Spotify.
