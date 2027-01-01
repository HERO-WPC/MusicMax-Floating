#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde_json::{json, Value};
use std::io::{self, Read, Write};
use std::sync::atomic::{AtomicBool, Ordering};
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

const MAX_MESSAGE: usize = 16 * 1024 * 1024;
const TICK_MS: u64 = 100;

static READY_SENT: AtomicBool = AtomicBool::new(false);
static WRITE_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());

fn send_message(message: Value) -> io::Result<()> {
    let body = serde_json::to_vec(&message).map_err(|e| io::Error::new(io::ErrorKind::InvalidData, e))?;
    if body.len() > MAX_MESSAGE {
        return Err(io::Error::new(io::ErrorKind::InvalidInput, "message too large"));
    }
    let _guard = WRITE_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let mut out = io::stdout().lock();
    let len = u32::try_from(body.len()).map_err(|_| io::Error::new(io::ErrorKind::InvalidInput, "message too large"))?;
    out.write_all(&len.to_ne_bytes())?;
    out.write_all(&body)?;
    out.flush()
}

fn read_message(stdin: &mut impl Read) -> io::Result<Option<Value>> {
    let mut len_bytes = [0u8; 4];
    match stdin.read_exact(&mut len_bytes) {
        Ok(()) => {}
        Err(e) if e.kind() == io::ErrorKind::UnexpectedEof => return Ok(None),
        Err(e) => return Err(e),
    }
    let len = u32::from_ne_bytes(len_bytes) as usize;
    if len > MAX_MESSAGE {
        return Err(io::Error::new(io::ErrorKind::InvalidInput, "message too large"));
    }
    let mut body = vec![0u8; len];
    stdin.read_exact(&mut body)?;
    serde_json::from_slice(&body)
        .map(Some)
        .map_err(|e| io::Error::new(io::ErrorKind::InvalidData, e))
}

/// Native Messaging uses stdin/stdout. The UI tells us it is ready before the
/// extension starts sending lyrics, so a message cannot arrive before the page can
/// receive it.
fn stdin_loop(app: AppHandle) {
    let mut stdin = io::stdin();
    loop {
        match read_message(&mut stdin) {
            Ok(Some(message)) => match message.get("type").and_then(Value::as_str) {
                Some("state") => {
                    let state = message.get("state").cloned().unwrap_or(Value::Null);
                    let _ = app.emit("native-state", state);
                }
                Some("close") => {
                    app.exit(0);
                    return;
                }
                _ => {}
            },
            Ok(None) => {
                // Chrome closed the port (for example, the extension was reloaded or
                // the Spotify tab was closed). The window goes away with the port.
                app.exit(0);
                return;
            }
            Err(_) => {
                app.exit(0);
                return;
            }
        }
    }
}

#[tauri::command]
fn ui_ready() {
    if READY_SENT.swap(true, Ordering::SeqCst) {
        return;
    }
    if send_message(json!({ "type": "ready" })).is_err() {
        return;
    }
    // A native Messaging port stays alive while messages flow. Ticks also let the
    // content script keep time when the Spotify tab is in the background.
    thread::spawn(|| loop {
        thread::sleep(Duration::from_millis(TICK_MS));
        if send_message(json!({ "type": "tick" })).is_err() {
            break;
        }
    });
}

#[tauri::command]
fn send_action(payload: Value) -> Result<(), String> {
    send_message(payload).map_err(|e| e.to_string())
}

#[tauri::command]
fn drag_window(window: tauri::WebviewWindow) -> Result<(), String> {
    window.start_dragging().map_err(|e| e.to_string())
}

#[tauri::command]
fn close_window(app: AppHandle) {
    app.exit(0);
}

fn main() {
    // On Wayland, X11/XWayland is the path that gives a normal client transparency,
    // real placement and window-manager control. Edge itself runs this way on the same
    // desktops. Keep pure Wayland as a fallback when there is no X server.
    #[cfg(target_os = "linux")]
    {
        if std::env::var_os("DISPLAY").is_some() {
            std::env::set_var("GDK_BACKEND", "x11");
            std::env::set_var("WINIT_UNIX_BACKEND", "x11");
        }
    }

    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            ui_ready,
            send_action,
            drag_window,
            close_window
        ])
        .setup(|app| {
            let window = app
                .get_webview_window("main")
                .ok_or_else(|| "main window missing".to_string())?;

            // A dialog is a floating window in tiling window managers such as
            // Hyprland, instead of being tiled next to the player.
            #[cfg(target_os = "linux")]
            {
                use gtk::prelude::*;
                if let Ok(gtk_window) = window.gtk_window() {
                    gtk_window.set_type_hint(gdk::WindowTypeHint::Dialog);
                    // Opening the lyrics window must not pull focus away from Spotify.
                    // Clicking it later still focuses it and its buttons still work.
                    gtk_window.set_focus_on_map(false);
                }
            }

            window.set_always_on_top(true)?;
            window.set_skip_taskbar(true)?;
            window.show()?;

            let handle = app.handle().clone();
            thread::spawn(move || stdin_loop(handle));
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running MusicMax Floating");
}
