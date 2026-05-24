#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::env;
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, Instant};
use tauri::{Manager, RunEvent};

struct ServerProcess(Mutex<Option<Child>>);

fn find_workspace_root() -> PathBuf {
    // In dev: src-tauri lives at <repo>/src-tauri, so parent of CARGO_MANIFEST_DIR is repo root.
    // In bundle: resolve via TAURI_APP_PATH env or default to executable's parent.
    if let Ok(manifest) = env::var("CARGO_MANIFEST_DIR") {
        let p = PathBuf::from(manifest);
        if let Some(parent) = p.parent() {
            return parent.to_path_buf();
        }
    }
    env::current_dir().unwrap_or_else(|_| PathBuf::from("."))
}

fn spawn_server() -> Option<Child> {
    let cwd = find_workspace_root();
    println!("[hermes-workspace] starting node server in {:?}", cwd);

    let node_path = which("node").unwrap_or_else(|| PathBuf::from("node"));

    let child = Command::new(node_path)
        .arg("server-entry.js")
        .current_dir(&cwd)
        .env("NODE_OPTIONS", "--max-old-space-size=2048")
        .env("PORT", "3000")
        .stdout(Stdio::inherit())
        .stderr(Stdio::inherit())
        .spawn();

    match child {
        Ok(c) => {
            println!("[hermes-workspace] server pid {}", c.id());
            Some(c)
        }
        Err(e) => {
            eprintln!("[hermes-workspace] failed to spawn node: {e}");
            None
        }
    }
}

fn which(bin: &str) -> Option<PathBuf> {
    let path = env::var_os("PATH")?;
    for dir in env::split_paths(&path) {
        let candidate = dir.join(bin);
        if candidate.is_file() {
            return Some(candidate);
        }
    }
    // Common Homebrew locations on Apple Silicon
    for p in ["/opt/homebrew/bin/node", "/usr/local/bin/node"] {
        if PathBuf::from(p).is_file() {
            return Some(PathBuf::from(p));
        }
    }
    None
}

fn wait_for_server(deadline: Duration) -> bool {
    let start = Instant::now();
    while start.elapsed() < deadline {
        if std::net::TcpStream::connect("127.0.0.1:3000").is_ok() {
            return true;
        }
        thread::sleep(Duration::from_millis(250));
    }
    false
}

fn main() {
    // Dev mode: `tauri dev` runs `beforeDevCommand` (pnpm dev) which already
    // spawns the Node server, so skip the Rust-side spawn to avoid port :3000
    // collisions. Release builds bundle no external dev server, so the Rust
    // sidecar is the only thing that starts the workspace server.
    let server = if cfg!(debug_assertions) {
        None
    } else {
        spawn_server()
    };
    let state = ServerProcess(Mutex::new(server));

    if !cfg!(debug_assertions) {
        thread::spawn(|| {
            if wait_for_server(Duration::from_secs(20)) {
                println!("[hermes-workspace] server ready on :3000");
            } else {
                eprintln!("[hermes-workspace] server did not bind within 20s");
            }
        });
    }

    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .manage(state)
        .setup(|_app| Ok(()))
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app_handle, event| {
            if let RunEvent::ExitRequested { .. } = event {
                let state: tauri::State<ServerProcess> = app_handle.state();
                let mut child_opt: Option<Child> = None;
                if let Ok(mut guard) = state.0.lock() {
                    child_opt = guard.take();
                }
                if let Some(mut child) = child_opt {
                    let _ = child.kill();
                    let _ = child.wait();
                }
            }
        });
}
