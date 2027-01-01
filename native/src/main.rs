#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde_json::{json, Value};
use std::fs;
use std::io::{self, Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WindowEvent};

const MAX_MESSAGE: usize = 16 * 1024 * 1024;
const TICK_MS: u64 = 100;

static READY_SENT: AtomicBool = AtomicBool::new(false);
static WRITE_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());

#[derive(Clone, Copy, Default)]
struct Geometry {
    width: u32,
    height: u32,
    x: i32,
    y: i32,
    size_known: bool,
    pos_known: bool,
    dirty: bool,
}

#[derive(Clone)]
struct GeometryState {
    path: PathBuf,
    geometry: Arc<Mutex<Geometry>>,
}

fn load_geometry(path: &Path) -> Geometry {
    let mut geometry = Geometry::default();
    let Ok(text) = fs::read_to_string(path) else {
        return geometry;
    };
    let Ok(value) = serde_json::from_str::<Value>(&text) else {
        return geometry;
    };
    let width = value
        .get("width")
        .and_then(Value::as_u64)
        .and_then(|v| u32::try_from(v).ok());
    let height = value
        .get("height")
        .and_then(Value::as_u64)
        .and_then(|v| u32::try_from(v).ok());
    let x = value
        .get("x")
        .and_then(Value::as_i64)
        .and_then(|v| i32::try_from(v).ok());
    let y = value
        .get("y")
        .and_then(Value::as_i64)
        .and_then(|v| i32::try_from(v).ok());
    if let (Some(width), Some(height), Some(x), Some(y)) = (width, height, x, y) {
        if (160..=8192).contains(&width) && (44..=8192).contains(&height) {
            geometry.width = width;
            geometry.height = height;
            geometry.x = x;
            geometry.y = y;
            geometry.size_known = true;
            geometry.pos_known = true;
        }
    }
    geometry
}

fn save_geometry(state: &GeometryState) {
    let mut geometry = state.geometry.lock().unwrap_or_else(|e| e.into_inner());
    if !geometry.dirty || !geometry.size_known || !geometry.pos_known {
        return;
    }
    if let Some(parent) = state.path.parent() {
        if fs::create_dir_all(parent).is_err() {
            return;
        }
    }
    let body = json!({
        "width": geometry.width,
        "height": geometry.height,
        "x": geometry.x,
        "y": geometry.y,
    });
    if fs::write(&state.path, body.to_string()).is_ok() {
        geometry.dirty = false;
    }
}

fn geometry_visible(window: &tauri::WebviewWindow, geometry: &Geometry) -> bool {
    let Ok(monitors) = window.available_monitors() else {
        return true;
    };
    if monitors.is_empty() {
        return true;
    }
    let right = geometry.x.saturating_add(geometry.width as i32);
    let bottom = geometry.y.saturating_add(geometry.height as i32);
    monitors.iter().any(|monitor| {
        let p = monitor.position();
        let s = monitor.size();
        let left = geometry.x.max(p.x);
        let top = geometry.y.max(p.y);
        let r = right.min(p.x.saturating_add(s.width as i32));
        let b = bottom.min(p.y.saturating_add(s.height as i32));
        r - left >= 64 && b - top >= 32
    })
}

fn apply_geometry(window: &tauri::WebviewWindow, state: &GeometryState) {
    let geometry = *state.geometry.lock().unwrap_or_else(|e| e.into_inner());
    if geometry.size_known {
        let _ = window.set_size(PhysicalSize::new(geometry.width, geometry.height));
    }
    if geometry.pos_known {
        if geometry_visible(window, &geometry) {
            let _ = window.set_position(PhysicalPosition::new(geometry.x, geometry.y));
        } else {
            let mut geometry = state.geometry.lock().unwrap_or_else(|e| e.into_inner());
            geometry.pos_known = false;
        }
    }
}

fn exit_app(app: &AppHandle) {
    if let Some(state) = app.try_state::<GeometryState>() {
        save_geometry(&state);
    }
    app.exit(0);
}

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
                    exit_app(&app);
                    return;
                }
                _ => {}
            },
            Ok(None) => {
                // Chrome closed the port (for example, the extension was reloaded or
                // the Spotify tab was closed). The window goes away with the port.
                exit_app(&app);
                return;
            }
            Err(_) => {
                exit_app(&app);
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
    exit_app(&app);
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

            let config_path = app
                .path()
                .app_config_dir()
                .map(|dir| dir.join("window.json"))
                .unwrap_or_else(|_| std::env::temp_dir().join("musicmax-floating-window.json"));
            let geometry = GeometryState {
                path: config_path.clone(),
                geometry: Arc::new(Mutex::new(load_geometry(&config_path))),
            };
            app.manage(geometry.clone());
            apply_geometry(&window, &geometry);

            let event_geometry = geometry.clone();
            window.on_window_event(move |event| match event {
                WindowEvent::Resized(size) => {
                    let mut current = event_geometry.geometry.lock().unwrap_or_else(|e| e.into_inner());
                    current.width = size.width;
                    current.height = size.height;
                    current.size_known = true;
                    current.dirty = true;
                }
                WindowEvent::Moved(position) => {
                    let mut current = event_geometry.geometry.lock().unwrap_or_else(|e| e.into_inner());
                    current.x = position.x;
                    current.y = position.y;
                    current.pos_known = true;
                    current.dirty = true;
                }
                WindowEvent::CloseRequested { .. } | WindowEvent::Destroyed => save_geometry(&event_geometry),
                _ => {}
            });

            window.set_always_on_top(true)?;
            window.set_skip_taskbar(true)?;
            window.show()?;

            let saver = geometry.clone();
            thread::spawn(move || loop {
                thread::sleep(Duration::from_millis(250));
                save_geometry(&saver);
            });

            let handle = app.handle().clone();
            thread::spawn(move || stdin_loop(handle));
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running MusicMax Floating");
}
