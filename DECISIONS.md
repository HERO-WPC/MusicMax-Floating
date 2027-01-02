# Decisions

Newest first. Read before changing behavior. Format: what, why, rejected, affects.

## Title and artist must both match; saved results are checked against the playing track
`scoreMatch` only adds the close-duration bonus after both the title and the artist match,
and automatic lookup rejects a best candidate that fails `matchesTrack()` (title and artist).
`cacheUsable()` also verifies non-manual found results against the playing track before
showing them. `CACHE_SELECTION` is 5 and the manifest version is 0.1.2.
Why: 罗大佑 - 新生代 was shown 野百合也有春天 (a different song by the same artist). The
winner scored exactly `MIN_SCORE` = 3 from artist (2) + duration (1), with no title match.
The wrong synced NetEase result had been saved under the current version marker, so bumping
the marker alone would not evict it; the displayed title/artist had to be validated too.
Rejected: adding a rule for those two songs; requiring an exact title only (cleanTitle
already strips versions/features and partial matches are intentional for uploads like
"Song (Live)"); clearing every saved lyric (it would drop manual picks and good timed
caches).
Affects: `background/match.js`, `background/lookup.js`, `background/index.js`,
`tests/match.test.js`, `tests/lookup.test.js`, README, CHANGELOG, CLAUDE.md.

## Cached results without timing belong to the loaded extension version
The cache marker is now a combination of `CACHE_SELECTION` and
`chrome.runtime.getManifest().version` (`cacheSelection(version)`). Plain and not-found
results are rechecked when that marker changes; synced LRCLIB results, synced optional-source
results while those sources remain allowed, and manual picks stay usable. Found plain results
also expire after 3 days so a newly uploaded timed version can be picked up without a code
release. The worker logs its version and cache marker at startup, and the manifest version is
0.1.1 so this reload is unambiguous.
Why: the earlier selection marker was bumped only by hand. A later query change shipped
without a marker bump, and the browser was also still running the older service worker;
plain results could therefore stay cached for their full 90-day life and hide an already
available timed upload. Linking the marker to the manifest version and expiring plain results
makes cache invalidation automatic for releases and lets new timed uploads appear later.
Rejected: asking users to clear the cache; relying only on a manually incremented
`CACHE_SELECTION`; re-querying every song on every play; expiring synced or hand-picked lyrics.
Affects: `background/lookup.js`, `background/index.js`, `background/cache.js`, `manifest.json`,
`tests/lookup.test.js`, `tests/cache.test.js`, README and CHANGELOG.

## Traditional and Simplified Chinese share one lyric match
Matching folds Traditional Chinese to Simplified with a single-character table generated
from OpenCC's t2s data (`background/hanzi.js`). `scoreMatch` uses the folded title and
artist, while `trackKey` keeps the existing unfolded text so saved lyrics, manual picks and
colors stay reachable. LRCLIB's automatic title+artist search and manual free-text search
query both the original and folded variants when they differ, in parallel, and merge the
results; if one variant fails, the other is still used, unless its result is empty (then the
source reports an error so "not found" isn't cached while part of the source was down). The
mapping is used only to find and rank lyrics, never to rewrite the displayed lyric text or the
stored cache key.
`CACHE_SELECTION` is 3, so a plain LRCLIB result cached by the previous selection is checked
once more.
Why: LRCLIB may list a synced upload only under one script. Spotify's "羅大佑 - 京城夜"
matched nine plain uploads, while the synced upload is listed as "罗大佑"; the exact artist
query could never see it. Matching alone would not fix it either, because that synced
candidate had a lower artist score than the plain exact-name upload.
Rejected: changing `norm`/`trackKey` (it would invalidate existing caches and manual picks);
querying only the title (the LRCLIB title-only result page did not contain the synced
upload); skipping the folded query when the exact query had any synced result (a live or
wrong-length synced upload would hide the correct studio upload); relying on LRCLIB to
convert scripts; fuzzy artist overlap alone (it would not find the candidate and risks
accepting a different artist); treating plain lyrics as timed.
Affects: `background/hanzi.js`, `background/match.js`, `background/sources/lrclib.js`,
`background/lookup.js`, `tests/match.test.js`, `tests/sources.test.js`,
`tests/lookup.test.js`.

## Synced LRCLIB uploads beat equally scored plain ones
`rank` now breaks score ties by preferring a candidate with synced lyrics, then the
recording length closest to the current track. The automatic lookup still fetches one
result per source, but it is now the synced one when an equally good upload fits. Cache
entries record `selection: 2`; a plain LRCLIB entry saved before that marker is rechecked
once, while manual picks and synced LRCLIB results remain usable.
Why: LRCLIB can return several uploads of the same song. A plain upload tied with a synced
upload could be first in API order, so a song with perfectly good timed lyrics showed a
static list and never advanced. Old cached plain results would have kept the bug after the
fix.
Rejected: making users clear their cache; fetching every candidate on every lookup;
trusting the API result order; changing the minimum match score.
Affects: `background/match.js`, `background/lookup.js`, `background/index.js`,
`tests/match.test.js`, `tests/lookup.test.js`.

## Very short native windows hide the translation instead of clipping
At 80px high or less, the minimal native window hides the current translation and keeps the
current original line on one line with ellipsis. At 81px and above the translation returns;
neighbour rows still follow the existing below-190px compact rule. The 44px minimum height
remains valid and the current line remains clickable.
Why: the native window could be resized to 1099×44; the current line plus translation was
taller than that, so both were visibly clipped. The thin bar is a legitimate custom size.
Rejected: increasing the minimum height (removing the thin bar), shrinking the font only
(the translation still overflowed), and leaving the clipped text scrollable.
Affects: `native/ui/style.css`, `native/README.md`, README, `docs/browser-check.md`.

## The minimal native overlay can show a configurable number of lyric rows
`nativeLineCount` (default 1; choices 1, 3, 5, 7) sets how many synced lyric rows the
native minimal overlay shows around the current line. 1 is the old single-line view. The
rows come from `lineWindow` in `content/pip-state.js`; `slotModel` uses the same slice for
the browser fallback and legacy three-slot payloads. Native rows include translations and
remain clickable; pressing a row sends its line index back to the extension. The full card
still uses `pipShowNeighbors`, and the browser fallback remains a three-line card. Window
dimensions stay manually drag-resizable and are saved as before.
Why: the single-line minimal window was too limiting, and the existing neighbour toggle only
affected the full card/card fallback. Showing the same display rows around the active line
keeps the page view and both floating surfaces aligned.
Rejected: using only 1 vs 3 lines from `pipShowNeighbors`; auto-resizing the window height
when the count changes (it would fight the saved geometry); giving the native UI its own
lyric source or running a second lyric clock.
Affects: `content/settings.js`, `content/pip-state.js`, `content/pip.js`, `content/main.js`,
`native/ui/main.js`, `native/ui/style.css`, README, `native/README.md`, and tests.

## Staying visible on every workspace is a compositor window rule
The documented Hyprland class rule now includes `pin = true`. This pins the native floating
window to all workspaces; the current KoolDots rule was given the same field, and new
native windows opened with it report `pinned: true`. Users who want the lyrics only on the
active workspace remove that field. The Tauri `alwaysOnTop` flag only affects stacking
within the current workspace; Hyprland's pin is a compositor rule applied to the floating
window at creation.
Why: switching workspaces hid the native window even though it stayed above tiled windows
in its own workspace. The extension cannot control this through its state or lyric APIs,
and the project already requires a class-matched Hyprland rule for decorations.
Rejected: relying on `alwaysOnTop` alone; calling Hyprland's IPC from the native host or
extension; claiming the browser fallback can be pinned the same way.
Affects: `README.md`, `native/README.md`, `docs/browser-check.md`; the local KoolDots
`user_window_rules.lua` rule was updated. Other compositors need their own all-workspace
window rule.

## A native cold start gets enough time to become ready
The Native Messaging bridge waits 20 s for the host's `ready` message instead of 5 s. The
Tauri/WebKitGTK host's first launch can take several seconds (7.6 s measured, warm launches
0.4–0.5 s); the old limit disconnected the host before its webview could call `ui_ready`.
After a timeout the page explains that native startup failed and asks for another P press,
which then opens the browser fallback with fresh user activation. It does not immediately
attempt Document PiP after the wait.
Why: the 5 s timeout turned a normal cold start into the browser-only experience, and a
delayed `requestWindow` after the wait could not use the original click's user activation.
Rejected: keeping the 5 s limit; treating a timeout as a missing host; automatically starting
Document PiP after waiting for the native timeout.
Affects: `background/native.js`, `content/main.js`, `tests/native-background.test.js`.

## The floating window has an optional native companion; Document PiP is the fallback
The floating window is now a separate Tauri 2 process launched by Native Messaging when
`nativeMessaging` is available and the host manifest is installed. Without the host, the
extension keeps using Document Picture-in-Picture. The extension still owns lookup, timing,
translation, settings and Spotify interaction; the native window only renders a state model
and sends back `press`, `note`, `settings`, close and tick actions.
Why: Document PiP is drawn by the browser. The Edge 158/Hyprland checks showed an opaque
content area, an Edge address/title bar and an unreliable 420×280 initial size, none of which
CSS can control. The native window uses Tauri's transparent, undecorated, always-on-top
window options and a GTK dialog type hint; on Linux it forces X11/XWayland when `DISPLAY`
exists so placement and translucency work under Hyprland. It does not steal focus on open.
Rejected: pretending a browser-only window can be transparent, Hyprland-only window rules
as the main architecture, and Electron (a viable fallback but larger than needed).
Affects: `native/`, `content/native-window.js`, `background/native.js`, `manifest.json`,
`scripts/install-native.mjs`, and `native/README.md`. Hyprland still keeps floating windows
above tiled windows, not above a focused fullscreen window or another floating window;
desktop blur depends on the compositor. The native host must be installed separately and the
extension reloaded once for the new permission and content script.

## Browser and native floating windows share one view model
`content/pip-state.js` exposes `slotModel` and `lineWindow`, `content/pip.js` exposes
`snapshot()`, `pressSlot`/`pressIndex`/`pressNote`, and `content/native-window.js` forwards
snapshots to the native host. The native UI renders `kind` (`synced`/`plain`/`status`),
`slots`, `rows`, `track`, `progress`, `note` and `settings`; it does not query Spotify or
run a second lyric clock. Both floating surfaces derive their active rows from the same
canonical display rows.
Why: the previous PiP bug came from two surfaces choosing different lyric rows. Keeping one
view model and one action path makes the browser fallback and native window agree, and lets
the existing PiP click handlers serve both.
Rejected: a native-only state machine, a second LRC parser or a second timer; sending raw
`result.lines` to one surface and display rows to another.
Affects: `content/pip-state.js`, `content/pip.js`, `content/native-window.js`,
`content/main.js`, `native/ui/main.js`, `tests/pip-state.test.js`, `tests/native-window.test.js`.

## The native window defaults to a minimal transparent overlay
`nativeMinimal` (default true) makes the native webview transparent and hides the header,
track, progress, footer and buttons. The newer `nativeLineCount` setting (default 1) controls
how many synced lyric rows are rendered around the current line; 1 restores the original
single-current-line view. Minimal mode falls back to the plain lyric list when no timeline
exists, and keeps status/error text visible. Lyric rows remain clickable. Turning the setting
off restores the full card, and `floatingOpacity` and `pipShowNeighbors` apply to that full
card; `pipFontSize` applies to both layouts. The Document PiP fallback stays a card.
Why: the requested form is a transparent overlay containing only the current lyric, with the
window size chosen by dragging the window edge. A translucent card with its own chrome is the
opposite of that, and opacity cannot make a card disappear when the user also wants manual
sizing.
Rejected: making the full card the default; hiding the native window's buttons while leaving
the card background; giving the browser fallback a second minimal DOM; adding a second lyric
clock or lookup path just for minimal mode.
Affects: `content/settings.js`, `content/main.js`, `content/pip.js`, `native/ui/style.css`,
`native/ui/main.js`, `native/ui/index.html`, `native/tauri.conf.json`, and tests.

## The native window remembers its manually resized geometry
The host saves `{ width, height, x, y }` to `window.json` in the Tauri app config directory
(`~/.config/com.musicmax.floating/window.json` on Linux) after size/move events and on exit.
On launch it restores the size and restores position only when it still overlaps a monitor.
The minimum size is 160×44, enough for a single lyric line. Delete `window.json` to reset to
the default 420×280.
Why: the overlay's useful shape depends on the user's desktop and lyric length; forcing
420×280 on every open would undo the manual resize the feature is meant to support.
Rejected: relying on the compositor to remember geometry; persisting only size; persisting
only the full-card mode; recreating the window from a fixed size on every open.
Affects: `native/src/main.rs`, `native/tauri.conf.json`, `tests/native-window.test.js`,
`native/README.md`, and README.

## Hyprland compositor decorations need a documented class-matched rule
Hyprland 0.57 draws its own 2px border, drop shadow and background blur even when the webview
is transparent. The documented rule matches the stable class `Musicmax-floating` and sets
`border_size = 0`, `no_shadow = true`, `no_blur = true`. The runtime `border_size` property
alone did not remove the visible frame; the window rule evaluated at creation did. The
repository does not edit user compositor configs; the rule is a documented setup step.
Why: CSS cannot remove compositor-drawn decorations, and other compositors implement the
same responsibility differently. Making this an explicit, optional setup step avoids a
hidden requirement while still allowing a fully text-only overlay.
Rejected: changing the global `general:border_size` (it would affect every window);
auto-editing user compositor configs; claiming the app can guarantee a borderless window on
every compositor; using `no_border`, which is not a valid 0.57 rule field in the tested
configuration.
Affects: `native/README.md`, README, `docs/browser-check.md`, `docs/feature-audit.md`; the
KoolDots Lua user config was updated locally for this environment. A different compositor or
configuration needs the equivalent window-decoration setting.

## The native card uses a fresh floatingOpacity setting
`floatingOpacity` (default 78, range 35–100) replaces `pipOpacity`. Existing saved
`pipOpacity` values are ignored by the known-key filter. The native card uses the new value;
100 still means fully opaque.
Why: the old control was tuned against an opaque browser window, where 100 was common and did
not correspond to a real translucent window. Reusing it would make the new native card solid
for exactly the users who had been adjusting transparency. The browser fallback now uses the
same fresh default.
Rejected: resetting the old key in place with a migration marker, silently clamping high
values, and keeping two different opacity controls.
Affects: `content/settings.js`, `content/main.js`, `tests/settings.test.js`, README and
`native/README.md`.

## Native desktop behavior is tested on Hyprland/XWayland, not promised for every compositor
The Tauri window is created `decorations: false`, `transparent: true`, `focus: false`,
`skipTaskbar: true`, with `alwaysOnTop` set from the config/setup and a GTK dialog type hint
plus `focus_on_map(false)` on Linux. The target was 420×280; resizing remains possible.
Why: under Wayland the compositor decides placement and stacking for xdg-shell clients.
Running through XWayland (as Edge itself does on the test machine) gives real ARGB
transparency, a 420×280 dialog and focus not being stolen while `focus_on_map(false)` still
allows clicks to focus it later.
Rejected: claiming click-through, fixed Wayland placement or always-above-fullscreen from
this code; adding a compositor rule as a hidden requirement.
Affects: `native/src/main.rs`, `native/tauri.conf.json`; platform caveats are in
`native/README.md`, README and `docs/browser-check.md`.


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

## Document PiP is the fallback; its limits stay browser-managed
The fork now has a native companion (see the first decision above). Document PiP remains the
fallback when the host is missing or cannot start. This section records why it cannot be the
only window and what users still get in that mode.
Why: in the Edge 158 Wayland check the PiP appeared as a generic `Microsoft-edge` floating client,
its native title inherited the opener, an Edge address/title bar stayed above the page, and raw
tests showed the PiP content area painted opaque even with transparent CSS backgrounds. The
requested 420×280 size is also only a request; `preferInitialWindowPlacement` plus a delayed
`resizeTo` is best-effort. Those are browser/compositor properties, not something a content
script can reliably control.
Rejected: fragile title/class rules, claiming OS-level always-on-top/placement, or promising
desktop transparency from Document PiP. True transparency and no browser frame are now the
native companion's job.
Affects: `docs/browser-check.md`; the fallback PiP header still shows a compact button when the
browser hands it an oversized window. The native host installation and fallback behavior are
covered by the native decision above.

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
