#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::Serialize;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct NativeInfo {
    version: String,
    config_dir: String,
    platform: String,
    telemetry: bool,
}

#[tauri::command]
fn native_info() -> NativeInfo {
    let config_dir = dirs::home_dir()
        .unwrap_or_default()
        .join(".relycode")
        .to_string_lossy()
        .to_string();
    NativeInfo {
        version: env!("CARGO_PKG_VERSION").to_string(),
        config_dir,
        platform: std::env::consts::OS.to_string(),
        telemetry: false,
    }
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![native_info])
        .run(tauri::generate_context!())
        .expect("failed to start RelyCode");
}
