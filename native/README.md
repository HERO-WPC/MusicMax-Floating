# MusicMax Floating native window

Optional companion window for MusicMax Floating. It is a separate Tauri 2 process
launched through Chrome/Edge Native Messaging when the extension has that host installed.
Without it, the extension falls back to its Document Picture-in-Picture window.

## Why a separate process

A Document PiP window is drawn by the browser: it stays opaque, keeps the browser's
address/title bar, and cannot be forced to an exact size on every compositor. A native
window can be transparent, frameless, always-on-top, exactly 420×280 and dragged from its
own header. The extension still owns lyric lookup, timing, translations and settings; the
window only renders the state it receives and sends back small actions.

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
  `{ type: "press", slot }`, `{ type: "note" }`, `{ type: "settings" }`
- The extension closes a window by disconnecting the port or sending `{ type: "close" }`.

The host opens its Tauri window immediately. The page calls the `ui_ready` command after
registering its listener; the host then sends `ready`, and the extension starts sending
state. A 100 ms tick from the host drives playback sync while the Spotify tab is hidden.
The webview does not query Spotify, fetch lyrics or run a second lyric clock.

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
- The card's translucency is real window transparency. Desktop blur behind it depends on
  the compositor (Hyprland's blur settings, for example); the app itself does not force
  compositor blur.

## Settings

The extension still owns `floatingOpacity` (default 78, range 35–100), `pipFontSize` and
`pipShowNeighbors`. The old browser-PiP `pipOpacity` key is ignored; its values were tuned
against an opaque browser window. The native card reads the current opacity, so a value of
100 makes the card fully opaque by definition.

If the native host is missing or cannot start, pressing <kbd>P</kbd> falls back to Document
Picture-in-Picture. The page view, sidebar card and floating window still share the display
rows from `content/lyrics-state.js`.

## Deliberate limits

- No automatic launch at login: the host is started by the extension's P shortcut/button.
- No mouse click-through: lyrics are clickable to seek.
- No Windows/macOS installer yet, and no Firefox host manifest yet.
- The translator API still needs browser user activation for an initial language-pack
  download. A click inside the native window is not a browser activation; clicks in the
  Spotify page or popup are. Already-downloaded translators work normally.
- Tauri dependencies keep their own licenses (MIT/Apache-2.0); the MusicMax source remains
  under PolyForm Noncommercial 1.0.0.
