# MusicMax Floating native window

Optional companion window for MusicMax Floating. It is a separate Tauri 2 process
launched through Chrome/Edge Native Messaging when the extension has that host installed.
Without it, the extension falls back to its Document Picture-in-Picture window.

## Why a separate process

A Document PiP window is drawn by the browser: it stays opaque, keeps the browser's
address/title bar, and cannot be forced to an exact size on every compositor. A native
window can be transparent, frameless, always-on-top and resized down to a single lyric
line. It opens at 420×280 with the minimal transparent layout by default and remembers
manual size/position changes. The extension still owns lyric lookup, timing, translations
and settings; the window only renders the state it receives and sends back small actions.

## Requirements

- Rust/Cargo and the [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/)
  for the platform. On Arch Linux this usually means `rust`, `base-devel`,
  `webkit2gtk-4.1` and `gtk3`.
- A Chromium browser (Edge/Chrome/Chromium) with the extension loaded.
- Node.js 22+ for the installer helper.

The native window is currently built and tested on Linux with X11/XWayland and Edge 158.
Chrome uses the same Chromium Native Messaging path but has not been separately verified. The
Rust code contains a Windows/macOS path, but those platforms have not been validated here.

## Build and install

```sh
npm run native:build
npm run native:install
```

The installer copies the release binary to
`~/.local/lib/musicmax-floating/musicmax-floating` and writes the Native Messaging host
manifest for every existing browser config directory:

- Edge: `~/.config/microsoft-edge/NativeMessagingHosts/com.musicmax.floating.json`
- Chrome: `~/.config/google-chrome/NativeMessagingHosts/com.musicmax.floating.json`
- Chromium: `~/.config/chromium/NativeMessagingHosts/com.musicmax.floating.json`

Then reload MusicMax in `edge://extensions` (or the matching page) and refresh the Spotify
tab. The extension's `nativeMessaging` permission and the new content script are only
loaded after that reload.

The default host manifest allows the unpacked extension at this repository path. A packaged
extension has a different id. Pass each one when installing:

```sh
npm run native:install -- --extension-id <store-extension-id>
```

To remove the installed host and manifests:

```sh
npm run native:install -- --uninstall
```

## Protocol

The background worker opens `chrome.runtime.connectNative("com.musicmax.floating")`.
Messages are JSON with Chrome's 4-byte native-endian length prefix.

- Extension → host: `{ type: "state", state }`
- Host → extension: `{ type: "ready" }`, `{ type: "tick" }`, and actions:
  `{ type: "press", index }` (or the legacy `{ type: "press", slot }`),
  `{ type: "note" }`, `{ type: "settings" }`
- The extension closes a window by disconnecting the port or sending `{ type: "close" }`.

The host opens its Tauri window immediately. The page calls the `ui_ready` command after
registering its listener; the host then sends `ready`, and the extension starts sending
state. A 100 ms tick from the host drives playback sync while the Spotify tab is hidden.
The webview does not query Spotify, fetch lyrics or run a second lyric clock.

## Minimal overlay and geometry

`nativeMinimal` defaults to true. In minimal mode the card hides the header, track,
progress, footer and buttons, makes its background fully transparent, and renders the
current lyric plus its translation. `nativeLineCount` (default 1; choices 1, 3, 5 and 7)
controls how many synced rows are shown around the current line; 1 is the original
single-current-line view. The rows come from the same display rows as the page view and
browser fallback. Untimed lyrics still fall back to the plain list, and status/error messages
stay visible. The window can be resized down to 160×44; timed rows are clickable to seek.
With more rows chosen, drag the window taller if they do not fit; the very-short-window
compact layout still hides neighbour rows below 190 px. At 80 px or less the current
translation is hidden and the original line is kept to one line with ellipsis, so the 44 px
minimum remains a usable single-line bar. There are no visible controls in minimal mode, so
settings open from the browser toolbar popup, and the extension's P shortcut or Esc (while
the window has focus) closes it.

Turning `nativeMinimal` off restores the full card: `floatingOpacity` (default 78) and
`pipShowNeighbors` take effect and the larger card chrome returns. `pipFontSize` applies to
both layouts. The Document PiP fallback always uses its card layout; the minimal settings
only affect the native window.

The host saves `{ width, height, x, y }` to the Tauri app config directory
(`window.json`, for example `~/.config/com.musicmax.floating/window.json`) while the user
resizes or moves the window, and on exit. At launch it restores the size and, if the
position still overlaps a monitor, the position. Delete the file to reset to 420×280.

## Linux / Hyprland notes

- When an X server is available (`DISPLAY` set), the process forces the GTK X11 backend.
  This gives ARGB transparency, window placement and compositor control on Hyprland even
  though the desktop session itself is Wayland. Without `DISPLAY`, it can still start on
  native Wayland, where placement and always-on-top are compositor-controlled.
- The GTK window is created as a dialog, so tiling compositors treat it as floating. Its
  `alwaysOnTop` flag is set, and `focus_on_map` is disabled so opening the lyrics does not
  pull focus from Spotify. Clicking it still focuses it.
- Hyprland keeps floating windows above tiled/maximized windows. A focused fullscreen
  window or another floating window can still cover it; that is compositor policy, not an
  extension setting. There is no click-through mode.
- The webview is transparent, but Hyprland still draws its own border, shadow and optionally
  background blur around the window. On Hyprland 0.57 with the Lua config, add a rule for
  the stable class:

  ```lua
  hl.window_rule({
    name = "user-musicmax-native-transparent",
    match = { class = "^Musicmax-floating$" },
    border_size = 0,
    no_shadow = true,
    no_blur = true,
    pin = true,
  })
  ```

  `border_size` removes the 2px frame (the old `noborder` field is not available in 0.57),
  `no_shadow` removes the drop shadow and `no_blur` keeps the transparent area from being
  frosted. `pin = true` pins the floating window to all workspaces, so it remains visible
  after switching workspaces; remove that line to keep it on the active workspace only.
  Reload the compositor config after adding the rule. The repository does not edit user
  compositor configs; without the rule, decorations drawn outside the webview remain
  visible. Other compositors need equivalent decoration-disabled and all-workspace window
  rules.

## Settings

The extension still owns `nativeMinimal` (default true), `nativeLineCount` (default 1;
choices 1, 3, 5 and 7), `floatingOpacity` (default 78, range 35–100), `pipFontSize` and
`pipShowNeighbors`. `nativeMinimal` selects the minimal transparent overlay described
above; `nativeLineCount` sets its synced row count. `floatingOpacity` and
`pipShowNeighbors` only affect the full card; `pipFontSize` applies to both. The old
browser-PiP `pipOpacity` key is ignored; its values were tuned against an opaque browser
window.

If the native host is missing or cannot start, pressing <kbd>P</kbd> falls back to Document
Picture-in-Picture. The page view, sidebar card and floating window still share the display
rows from `content/lyrics-state.js`.

## Deliberate limits

- No automatic launch at login: the host is started by the extension's P shortcut/button.
- No mouse click-through: lyrics are clickable to seek.
- Minimal mode has no in-window settings/close buttons; use the extension's toolbar popup
  and P/Esc. The browser fallback is not a minimal transparent window.
- The repository does not install compositor window rules; borderless/shadowless output and
  staying visible after a workspace switch on Hyprland both require the rule documented
  above (`pin = true` for the latter).
- No Windows/macOS installer yet, and no Firefox host manifest yet.
- The translator API still needs browser user activation for an initial language-pack
  download. A click inside the native window is not a browser activation; clicks in the
  Spotify page or popup are. Already-downloaded translators work normally.
- Tauri dependencies keep their own licenses (MIT/Apache-2.0); the MusicMax source remains
  under PolyForm Noncommercial 1.0.0.
