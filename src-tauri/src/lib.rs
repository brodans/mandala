use serde::{Deserialize, Serialize};

#[tauri::command]
fn get_platform() -> String {
    std::env::consts::OS.to_string()
}

#[tauri::command]
fn get_app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct WifiApInput {
    pub ssid: String,
    pub bssid: String,
    pub rssi: i32,
    pub frequency: i32,
    pub channel: i32,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ChannelRating {
    pub band: String,
    pub channel: i32,
    pub score: i32,
    pub aps: i32,
    pub max_rssi: i32,
}

#[tauri::command]
fn analyze_wifi_channels(aps: Vec<WifiApInput>) -> Vec<ChannelRating> {
    use std::collections::HashMap;
    fn band(freq: i32) -> &'static str {
        if freq >= 5925 { "6" } else if freq > 5000 { "5" } else if freq > 2400 { "2.4" } else { "unknown" }
    }
    let mut map: HashMap<(String, i32), (i32, i32)> = HashMap::new(); // (count, max_rssi)
    for ap in aps {
        let b = band(ap.frequency).to_string();
        if b == "unknown" || ap.channel <= 0 { continue; }
        let e = map.entry((b, ap.channel)).or_insert((0, -127));
        e.0 += 1;
        if ap.rssi > e.1 { e.1 = ap.rssi; }
    }
    let mut out: Vec<ChannelRating> = map.into_iter().map(|((b, ch), (count, max_rssi))| {
        let congestion_penalty = count * 12;
        let strength_penalty = (100 + max_rssi).max(0);
        let score = (100 - congestion_penalty - (strength_penalty as f32 * 0.35) as i32).max(0);
        ChannelRating { band: b, channel: ch, score, aps: count, max_rssi }
    }).collect();
    out.sort_by(|a, b| a.band.cmp(&b.band).then(b.score.cmp(&a.score)).then(a.channel.cmp(&b.channel)));
    out
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![get_platform, get_app_version, analyze_wifi_channels])
        .run(tauri::generate_context!())
        .expect("error while running Mandala Net");
}
