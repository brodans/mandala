use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct AppInfo {
    pub name: String,
    pub package_name: String,
    pub is_system: bool,
    pub is_blocked_wifi: bool,
    pub is_blocked_cellular: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ParsedVpnConfig {
    pub name: String,
    pub server: String,
    pub port: u16,
    pub proto: String,
    pub has_auth: bool,
    pub has_cert: bool,
    pub has_key: bool,
    pub has_ca: bool,
    pub remotes: Vec<String>,
    pub cipher: String,
    pub dev: String,
}

#[tauri::command]
fn get_platform() -> String {
    std::env::consts::OS.to_string()
}

#[tauri::command]
fn get_app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

#[tauri::command]
fn parse_vpn_config(name: String, config: String) -> ParsedVpnConfig {
    let mut server = String::new();
    let mut port: u16 = 1194;
    let mut proto = "udp".to_string();
    let mut remotes: Vec<String> = Vec::new();
    let mut cipher = String::new();
    let mut dev = String::new();

    for line in config.lines() {
        let t = line.trim();
        if t.is_empty() || t.starts_with('#') || t.starts_with(';') {
            continue;
        }
        let parts: Vec<&str> = t.split_whitespace().collect();
        if parts.is_empty() { continue; }
        let key = parts[0].to_ascii_lowercase();
        match key.as_str() {
            "remote" => {
                if parts.len() >= 2 {
                    let host = parts[1].to_string();
                    let p = parts.get(2).and_then(|v| v.parse::<u16>().ok());
                    let pr = parts.get(3).map(|v| v.to_ascii_lowercase());
                    if server.is_empty() {
                        server = host.clone();
                        if let Some(pp) = p { port = pp; }
                        if let Some(pp) = pr.as_ref() {
                            if pp == "tcp" || pp == "udp" { proto = pp.clone(); }
                        }
                    }
                    let mut entry = host;
                    if let Some(pp) = p { entry.push_str(&format!(":{pp}")); }
                    if let Some(pp) = pr.as_ref() { entry.push_str(&format!("/{pp}")); }
                    remotes.push(entry);
                }
            }
            "port" => {
                if let Some(p) = parts.get(1).and_then(|v| v.parse::<u16>().ok()) { port = p; }
            }
            "proto" => {
                if let Some(p) = parts.get(1) {
                    let pl = p.to_ascii_lowercase();
                    if pl.starts_with("tcp") { proto = "tcp".to_string(); }
                    else if pl.starts_with("udp") { proto = "udp".to_string(); }
                }
            }
            "cipher" => { if let Some(v) = parts.get(1) { cipher = (*v).to_string(); } }
            "dev" => { if let Some(v) = parts.get(1) { dev = (*v).to_string(); } }
            _ => {}
        }
    }

    let cfg_l = config.to_lowercase();
    let has_auth = cfg_l.contains("auth-user-pass");
    let has_cert = cfg_l.contains("cert ");
    let has_key = cfg_l.contains("key ");
    let has_ca = cfg_l.contains("ca ");

    ParsedVpnConfig {
        name: if name.trim().is_empty() { if server.is_empty() { "VPN Profile".to_string() } else { server.clone() } } else { name.trim().to_string() },
        server,
        port,
        proto,
        has_auth,
        has_cert,
        has_key,
        has_ca,
        remotes,
        cipher,
        dev,
    }
}

#[tauri::command]
fn validate_vpn_profile(server: String, port: u16, proto: String) -> Result<bool, String> {
    let s = server.trim();
    if s.is_empty() { return Err("Server kosong".to_string()); }
    if port == 0 { return Err("Port tidak valid".to_string()); }
    let p = proto.to_ascii_lowercase();
    if p != "udp" && p != "tcp" { return Err("Proto harus udp/tcp".to_string()); }
    if s.chars().any(|c| c.is_whitespace()) { return Err("Server tidak boleh mengandung spasi".to_string()); }
    Ok(true)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![get_platform, get_app_version, parse_vpn_config, validate_vpn_profile])
        .run(tauri::generate_context!())
        .expect("error while running Mandala Net");
}
