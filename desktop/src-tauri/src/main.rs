//! Tebea's desktop shell: one window that shows the static site from `web/build`, bundled into the
//! app. The site does not call Rust (no commands, no capabilities); the engine stays WASM in a Web
//! Worker, exactly as on the web.

// No console window behind the app in release builds on Windows.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{Url, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_opener::OpenerExt;

/// The bundled site: `http://tauri.localhost` on Windows, `tauri://localhost` on macOS, and the
/// Vite dev server in `tauri dev`.
fn is_app_url(url: &Url) -> bool {
    let bundled = match url.scheme() {
        "tauri" => true,
        "http" | "https" => url.host_str() == Some("tauri.localhost"),
        _ => false,
    };
    // Only `tauri dev` (a debug build) loads the Vite dev server.
    let dev_server =
        cfg!(debug_assertions) && url.scheme() == "http" && url.host_str() == Some("localhost");
    bundled || dev_server
}

/// Links to other sites open in the default browser, so the window never leaves Tebea.
fn opens_outside(url: &Url) -> bool {
    matches!(url.scheme(), "http" | "https" | "mailto")
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let handle = app.handle().clone();
            WebviewWindowBuilder::new(app, "main", WebviewUrl::default())
                .title("Tebea")
                .inner_size(1280.0, 800.0)
                .min_inner_size(360.0, 560.0)
                .on_navigation(move |url| {
                    if is_app_url(url) {
                        return true;
                    }
                    if opens_outside(url) {
                        // Best effort: if no browser is set, the click does nothing.
                        let _ = handle.opener().open_url(url.as_str(), None::<&str>);
                    }
                    false
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Tebea could not start the window");
}

#[cfg(test)]
mod tests {
    use super::*;

    fn url(s: &str) -> Url {
        Url::parse(s).unwrap()
    }

    #[test]
    fn bundled_pages_stay_in_the_window() {
        assert!(is_app_url(&url("http://tauri.localhost/sandbox?mode=tm")));
        assert!(is_app_url(&url("tauri://localhost/soal")));
    }

    #[test]
    fn other_sites_leave_the_window() {
        let github = url("https://github.com/AldebaranHere/tebea");
        assert!(!is_app_url(&github));
        assert!(opens_outside(&github));
        assert!(!is_app_url(&url("https://tauri.localhost.example.com/")));
    }

    #[test]
    fn other_schemes_are_dropped() {
        let file = url("file:///C:/Windows/win.ini");
        assert!(!is_app_url(&file));
        assert!(!opens_outside(&file));
    }
}
