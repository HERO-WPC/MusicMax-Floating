# Decisions

Newest first. Read before changing behavior. Format: what, why, rejected, affects.

## The 0.1 interface is Simplified Chinese
All extension surfaces (popup, welcome page, Spotify view/card, manual search, settings, errors, PiP) use Simplified Chinese. Provider ids (`LRCLIB`, `Genius`, `NetEase`) stay stable internally and are mapped to Chinese labels only for display; NetEase shows as “网易云音乐”. The translation target remains selectable and is not forced to Chinese.
Why: the 0.1 product is being used in a Chinese-speaking environment, and the upstream UI was entirely English.
Rejected: a bilingual language switch in 0.1 (extra state for every surface); changing provider ids and cache keys just to localize labels.
Affects: `manifest.json`, `content/settings.js`, `content/view.js`, `content/card.js`, `content/picker.js`, `content/pip.js`, `content/main.js`, `popup/`, `welcome/`, error messages from background, and localization-related tests.

## MusicMax Floating 0.1 removes the visual extras and Always-use
The fork keeps lyric lookup, timing, translation, manual search and the in-page view/card. Ambient light, karaoke, romanization, sparkles, image sharing, fullscreen and the “Always use MusicMax lyrics” override were removed together with their settings and modules.
Why: 0.1 is a focused floating-lyrics product; those features accounted for most of the settings surface and the largest page-override path.
Rejected: keeping hidden settings or half-wired controls; a settings UI that still offers features 0.1 cannot display.
Affects: `content/settings.js`, `content/main.js`, `content/spotify-lyrics.js`, `content/lyrics.js`, `manifest.json`, removed `ambient.js`, `sparkles.js`, `share.js`, and the tests.

## The floating window owns no lyric engine
`content/pip.js` renders lines, active index, translation, source and progress supplied by `content/main.js`; `content/pip-state.js` holds the pure slice/clock helpers.
Why: a second query path, LRC parser or playback timer would drift from the page view and duplicate work the upstream sync logic already does.
Rejected: fetching lyrics or tracking Spotify position inside the PiP; reusing `LyricsList` and its karaoke DOM inside a small window.
Affects: the PiP opens with what main already computed; translation can still be triggered by a click inside the PiP and `spLyrics.retry()`.

## Legacy settings are ignored, and reset writes the known defaults
Loading filters saved settings to the current schema. A saved value for a removed feature is ignored instead of breaking startup; reset writes a clean default object.
Why: existing users upgrade with old keys such as `karaoke`, `ambient` or `alwaysOurs` in storage.
Rejected: deleting unknown keys while reading every page; a missing default crashing on an old upgrade.
Affects: `content/settings.js`, `tests/settings.test.js`.

## Document PiP stays browser-managed; no native-window promises
The fork does not add Hyprland rules, a title-based window matcher, click-through emulation or a Tauri/native backend. Documentation states the observed browser limits.
Why: in the Edge 158 Wayland check the PiP appeared as a generic `Microsoft-edge` floating client, its native title inherited the opener, an Edge address/title bar stayed above the page, and raw tests showed the PiP content area painted opaque even with transparent CSS backgrounds. The requested 420×280 size is also only a request; `preferInitialWindowPlacement` plus a delayed `resizeTo` is best-effort. Those are browser/compositor properties, not something a content script can reliably control.
Rejected: fragile title/class rules, claiming OS-level always-on-top/placement, or promising desktop transparency from Document PiP. If true transparency and no browser frame become required, a Tauri/native companion is the separate design to evaluate.
Affects: `docs/browser-check.md`; the PiP header shows a compact button when the browser hands it an oversized window; future 0.2 decisions about a native window would need a separate design.

## The page view and floating window share display rows
`content/lyrics-state.js` adds the intro-break row once; the page view, sidebar card and PiP all use that array for line data. The PiP receives the same rows and the same translation array.
Why: the PiP briefly used raw `result.lines` while the page view added a t=0 intro row. For songs with a long intro, the active index and translations were one row ahead in the floating window.
Rejected: a second PiP-specific intro-break rule; letting each surface decide its own rows.
Affects: `content/lyrics-state.js`, `content/lyrics.js`, `content/pip.js`, `content/main.js`, `tests/lyrics-state.test.js`.

## The Firefox package gets its own add-on id
`GECKO_ID` is now `musicmax-floating@thock` instead of upstream `musicmax@thock`.
Why: a separate fork should not collide with the upstream add-on if both are installed.
Rejected: reusing the upstream id; dropping Firefox packaging.
Affects: `scripts/package.mjs`, `tests/package.test.js`.

## README: Chrome user count is typed in by hand
The "Chrome users" badge is a static shields.io badge. Update the number from the store dashboard.
Why: shields.io's live users badge says "not found" for every extension tried (2026-12-22). Its version and rating badges still work, so those stay live.
Rejected: badgen.net (shows 0 users), leaving a red error on the page.
Affects: the number goes stale unless updated. The profile README (Allouche-Adam repo) has its own copy of it.

## License: PolyForm Noncommercial + paid commercial license
PolyForm Noncommercial 1.0.0 instead of MIT. Anyone may use, fork and change it with credit; making money from it needs a paid license from the owner. Contributors agree (CONTRIBUTING.md) that their code can be licensed commercially too.
Why: the owner's rule for all their projects: no one makes money from their code without them.
Rejected: MIT (lets anyone sell it), GPL-3.0 (allows selling as long as the source is published).
Affects: copies taken while it was MIT stay MIT. The Firefox add-on page has its own license setting to change. Not "open source" by the official definition any more ("source available").

## Welcome page's pop-out picture is a real screenshot
`welcome/popout.webp` is cropped from `assets/popout.jpg`: a real song's cover and about 11 lines of its lyrics, shipped in the zip.
Why: it shows the real window; the README and store screenshots already show the same kind of content. Chosen by the owner, knowing a store reviewer could object.
Rejected: an HTML mockup with invented lines; blurring the cover and lyrics.
Affects: if a store review flags it, replace it with one of those.

## Upcoming lines fade; "Fade other lines" has three presets
Upcoming lines are the cover tint at 60% (Medium, default), past lines 45%. Light = the look before 3.7 (100% / 50%), Strong = 45% / 30%.
Why: the tint comes from the cover; on pale covers it's nearly white, so the white current line didn't stand out (user feedback). Medium keeps upcoming lines at about 4:1 contrast and past lines at about 3:1 on light and dark covers. Strong goes below that on purpose (upcoming about 3:1, past about 2:1) for people who want only the current line to stand out.
Rejected: a free slider (people can't tell what value they want, as with karaoke speed); darker tint math per cover (more code, same result).
Affects: `FADES` in `content/lyrics.js`, `--sgl-next-opacity` / `--sgl-past-opacity` in `content.css`; synced lyrics only.

## Opening Spotify's big view for our lyrics: watch the page, skip the cover flight
`openView()` waits for the big view with a MutationObserver (runs before the browser paints), and while it opens, `html.sgl-opening` hides Spotify's cover animation (view transition `cinema-npv-media`) for 1 s.
Why: Spotify builds the view on its cover tab; a 40 ms timer let the cover, Credits and queue show for up to a second, and the flying cover is drawn above the whole page, over our lyrics.
Rejected: hiding Spotify's view for a fixed 2 s (too short when Spotify is slow, an empty view when we have nothing).
Affects: only views MusicMax opens (card's expand, mic, L). Spotify's own expand button is untouched. The transition name is Spotify's: if the cover flashes again, check that name first.

## Renamed Spotify selectors keep the old name for a while
When Spotify renames an element, `content/spotify.js` lists the new and old selectors together (`new, old`) and notes when the old one can go.
Why: Spotify rolls layouts out gradually; some users keep the old page for weeks. The two names point at the same element, so matching either can't pick the wrong one.
Rejected: switching to the new name only (users still on the old layout would lose it).
Affects: `SEL.widget`, `SEL.title`, `SEL.artist` (November 2026).

## Live tests drive Brave over DevTools, no dependencies
`tests/e2e/spotify.mjs` talks the Chrome DevTools Protocol through Node's built-in WebSocket and prints text, not screenshots.
Why: Spotify needs Widevine, missing from Chrome for Testing and Playwright's Chromium; Google Chrome 137+ ignores `--load-extension`. Brave has both. No dependencies, like the zip script.
Rejected: Playwright / Puppeteer (a dependency; their default flags block Widevine and extensions); an MCP server (still many steps per test).
Affects: the test reads state inside MusicMax's content-script world, reusing `SGL.spotify`. Only the track page's play button selector lives in the test, since the extension never uses it.

## Light on Spotify's lyrics follows the screen
Why: "off with Always-use" left fallback songs flat once Spotify's lyrics could show there.
Rejected: keeping the light off with Always-use.
Affects: `lightSpotifyLyrics()`. Must stay off while MusicMax's view covers them (performance).

## Always-use: Spotify's lyrics beat plain lyrics
MusicMax replaces Spotify's only with synced or hand-picked lyrics.
Why: Spotify's are official and usually timed; Genius has no timing.
Rejected: always showing MusicMax's lyrics.
Affects: `beatsSpotify()`, hiding Spotify's lyrics, fallback notes, the light, the pop-out.

## Pop-out mirrors Spotify's lines from the page
Why: better than "No lyrics found" when Spotify has them.
Rejected: fetching them from Spotify's API (needs each user to log in).
Limit: they exist only while on the page; no timing, so no fill. Clicking a line presses the same line in Spotify's lyrics.

## Retries don't count as waiting
With Always-use, only the first lookup hides Spotify's lyrics.
Why: counting retries made the view flicker every 5 s, 30 s and 2 min.

## Translation stays on-device, no bundled languages
Why: an extension of about 90 KB can't ship models of tens of MB per pair; lyrics stay private. Firefox has no translator.
Rejected: bundling models; an online translator. Possible later: NetEase's Chinese translations (unverified).

## What's new is a dot and a card, never a tab
Why: tabs opening after background updates annoy people. Only announced releases show it.

## Lyrics view lives in Spotify's Now Playing view
Why: same header and icons as Spotify. The player bar button opens the narrow panel; its Expand button opens the big view.
Rejected: our own full-page overlay as the default (still the fallback).

## No glow on videos
Why: blurring a moving picture looked messy. Covers under a video get none either.

## Share menu doesn't block Spotify's right-click menu (reverted)
Spotify's menu opens in the browser's top layer, above ours. Stopping it was tried in 3.7 work and reverted on request; the issue is still open.

## Per-song karaoke pace
Fill time = syllables ÷ song pace, never past the next line. Pace is the 75th percentile of syllables per second.
Why: lines followed by a pause look slow; a fixed speed crawled on rap or raced on ballads.
Rejected: a speed slider (the right value differs per song); NetEase word timing (limited, unofficial).

## LRCLIB first; Genius & NetEase optional
Why: LRCLIB is open and has timing. The others need permission and are off by default.
Since 3.7 they're offered loudly instead: the main button when nothing is found, and the recommended switch on the welcome page.
Rejected (3.7): on by default as required permissions. Chrome disables an extension whose update adds required permissions until each user accepts, and every song would go to NetEase without opting in.

## Blur inside tiny canvases
Why: CSS blur on enlarged elements re-renders at full size (it caused the lag).

## Answer `pointerup` on the disabled mic
Why: React owns the button, and disabled buttons never fire `click`.

## Poll Spotify's current line
Why: Spotify moves the highlight without any page change a MutationObserver can see.

## Plain JavaScript, no build step
Why: small, and store reviewers read the exact code.
