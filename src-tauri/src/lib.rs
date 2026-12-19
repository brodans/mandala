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
        .invoke_handler(tauri::generate_handler![get_platform, get_app_version, parse_vpn_config, validate_vpn_profile, analyze_wifi_channels, mandala_pair_start, mandala_pair_stop, mandala_pair_status])
        .run(tauri::generate_context!())
        .expect("error while running Mandala Net");
}

// ─── Mandala Pair native Rust transport ─────────────────────────────────────
// Built-in local transfer server: pairing token, receiver storage, download,
// resumable upload sessions, checksum metadata, transfer inbox/history, and
// WebSocket relay. E2EE is performed by the web UI (WebCrypto AES-GCM) using
// the shared token-derived key; server stores ciphertext/bytes as received.
use std::sync::{Arc, Mutex, OnceLock};
use std::path::PathBuf;
use std::io::Write;
use tauri::Emitter;
use tokio::sync::broadcast;
use axum::{extract::{ws::{Message, WebSocket, WebSocketUpgrade}, Multipart, Path, Query, State}, http::{HeaderMap, StatusCode}, response::IntoResponse, routing::{get, post}, Json, Router};

#[derive(Clone)]
struct PairState { events: broadcast::Sender<PairEvent>, app: tauri::AppHandle, token: String, storage_dir: PathBuf }
#[derive(Clone, Debug)]
enum PairPayload { Text(String), Binary(Vec<u8>) }
#[derive(Clone, Debug)]
struct PairEvent { sender: String, payload: PairPayload }
static PAIR_RUNTIME: OnceLock<Mutex<Option<Arc<PairRuntime>>>> = OnceLock::new();
struct PairRuntime { stop: broadcast::Sender<()>, port: u16, clients: Arc<std::sync::atomic::AtomicUsize>, max_clients: usize, token: String }

#[derive(Debug, Serialize, Clone)]
struct PairInfo { name: String, version: String, host: String, port: u16, primary_url: String, urls: Vec<String>, ws_url: String, https_required: bool, token: String }

#[derive(Debug, Serialize, serde::Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
struct TransferRecord {
    id: String,
    name: String,
    size: u64,
    checksum: String,
    mime: String,
    created_at: u64,
    from: String,
    encrypted: bool,
    stored: bool,
    path: String,
    status: String,
}

#[derive(Debug, Serialize, serde::Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
struct UploadSession {
    upload_id: String,
    name: String,
    total: u64,
    received: u64,
    checksum: String,
    mime: String,
    encrypted: bool,
    created_at: u64,
    updated_at: u64,
    status: String,
    part_path: String,
}

#[tauri::command]
async fn mandala_pair_start(app: tauri::AppHandle, port: Option<u16>) -> Result<PairInfo, String> {
    let port = port.unwrap_or(0);
    let runtime_store = PAIR_RUNTIME.get_or_init(|| Mutex::new(None));
    {
        let guard = runtime_store.lock().map_err(|_| "Runtime lock rusak")?;
        if guard.is_some() { return Err("Mandala Pair sudah aktif".into()); }
    }
    let listener = tokio::net::TcpListener::bind(("0.0.0.0", port)).await.map_err(|e| e.to_string())?;
    let actual_port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let (events, _) = broadcast::channel::<PairEvent>(256);
    let (stop, _) = broadcast::channel::<()>(1);
    let clients = Arc::new(std::sync::atomic::AtomicUsize::new(0));
    let token = format!("{:06}", (uuid::Uuid::new_v4().as_u128() % 1_000_000u128));
    let storage_dir = std::env::temp_dir().join("mandala-pair").join(uuid::Uuid::new_v4().to_string());
    std::fs::create_dir_all(&storage_dir).map_err(|e| e.to_string())?;
    let state = PairState { events, app: app.clone(), token: token.clone(), storage_dir: storage_dir.clone() };
    let app_handle = app.clone();
    let info = pair_info(actual_port, &token);
    let max_clients = 64usize;
    let runtime = Arc::new(PairRuntime { stop: stop.clone(), port: actual_port, clients: clients.clone(), max_clients, token });
    {
        let mut guard = runtime_store.lock().map_err(|_| "Runtime lock rusak")?;
        *guard = Some(runtime);
    }
    tokio::spawn(async move {
        let _ = app_handle.emit("mandala-pair-status", serde_json::json!({"running": true, "port": actual_port, "clients": 0}));
        let app = Router::new()
            .route("/", get(native_pair_index))
            .route("/health", get(|| async { Json(serde_json::json!({"ok": true})) }))
            .route("/info", get(native_pair_info))
            .route("/config", get(native_pair_config))
            .route("/metrics", get(native_pair_metrics))
            .route("/upload", post(pair_upload))
            .route("/upload/session", post(pair_upload_session_create))
            .route("/upload/session/:id", get(pair_upload_session_status).put(pair_upload_session_chunk).post(pair_upload_session_finish).delete(pair_upload_session_cancel))
            .route("/transfers", get(pair_transfers_list).delete(pair_transfers_clear))
            .route("/transfers/:id", get(pair_transfer_get).delete(pair_transfer_delete))
            .route("/download/:id", get(pair_download))
            .route("/ws", get(pair_ws))
            .with_state(state);
        let mut shutdown = stop.subscribe();
        let server = axum::serve(listener, app).with_graceful_shutdown(async move { let _ = shutdown.recv().await; });
        let _ = server.await;
        if let Some(store) = PAIR_RUNTIME.get() {
            if let Ok(mut guard) = store.lock() { *guard = None; }
        }
        let _ = app_handle.emit("mandala-pair-status", serde_json::json!({"running": false, "port": actual_port, "clients": 0}));
    });
    Ok(info)
}

#[tauri::command]
fn mandala_pair_stop() -> Result<(), String> {
    let store = PAIR_RUNTIME.get_or_init(|| Mutex::new(None));
    let runtime = store.lock().map_err(|_| "Runtime lock rusak")?.take();
    if let Some(runtime) = runtime { let _ = runtime.stop.send(()); Ok(()) } else { Err("Mandala Pair belum aktif".into()) }
}

#[tauri::command]
fn mandala_pair_status() -> serde_json::Value {
    let runtime = PAIR_RUNTIME.get().and_then(|s| s.lock().ok()).and_then(|g| g.clone());
    serde_json::json!({
        "running": runtime.is_some(),
        "port": runtime.as_ref().map(|r| r.port).unwrap_or(0),
        "clients": runtime.as_ref().map(|r| r.clients.load(std::sync::atomic::Ordering::Relaxed)).unwrap_or(0),
        "maxClients": runtime.as_ref().map(|r| r.max_clients).unwrap_or(64),
        "token": runtime.as_ref().map(|r| r.token.clone()).unwrap_or_default()
    })
}

async fn native_pair_config() -> impl IntoResponse {
    let max_clients = PAIR_RUNTIME.get()
        .and_then(|store| store.lock().ok())
        .and_then(|guard| guard.as_ref().map(|runtime| runtime.max_clients))
        .unwrap_or(64);
    Json(serde_json::json!({
        "name": "Mandala Pair",
        "transport": "native-rust",
        "webrtc": true,
        "websocket": true,
        "maxMessageBytes": 1_048_576,
        "maxClients": max_clients
    }))
}

async fn native_pair_metrics() -> impl IntoResponse {
    let (running, clients, max_clients, port) = PAIR_RUNTIME.get()
        .and_then(|store| store.lock().ok())
        .and_then(|guard| guard.as_ref().map(|runtime| (true, runtime.clients.load(std::sync::atomic::Ordering::Relaxed), runtime.max_clients, runtime.port)))
        .unwrap_or((false, 0, 64, 0));
    Json(serde_json::json!({ "running": running, "clients": clients, "maxClients": max_clients, "port": port }))
}

fn pair_now() -> u64 { std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0) }

fn pair_token_ok(state: &PairState, headers: &HeaderMap, query: &std::collections::HashMap<String, String>) -> bool {
    let q = query.get("token").cloned().unwrap_or_default();
    let h = headers.get("x-mandala-pair-token").and_then(|v| v.to_str().ok()).unwrap_or("").to_string();
    let got = if !h.is_empty() { h } else { q };
    !got.is_empty() && got == state.token
}

fn transfers_path(dir: &PathBuf) -> PathBuf { dir.join("transfers.json") }
fn sessions_path(dir: &PathBuf) -> PathBuf { dir.join("sessions.json") }

fn read_json_file<T: serde::de::DeserializeOwned + Default>(path: &PathBuf) -> T {
    std::fs::read_to_string(path).ok().and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default()
}
fn write_json_file<T: serde::Serialize>(path: &PathBuf, value: &T) -> Result<(), String> {
    let tmp = path.with_extension("json.tmp");
    let data = serde_json::to_string_pretty(value).map_err(|e| e.to_string())?;
    std::fs::write(&tmp, data).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, path).map_err(|e| e.to_string())
}

fn load_transfers(dir: &PathBuf) -> Vec<TransferRecord> { read_json_file(&transfers_path(dir)) }
fn save_transfers(dir: &PathBuf, items: &Vec<TransferRecord>) -> Result<(), String> { write_json_file(&transfers_path(dir), items) }
fn load_sessions(dir: &PathBuf) -> Vec<UploadSession> { read_json_file(&sessions_path(dir)) }
fn save_sessions(dir: &PathBuf, items: &Vec<UploadSession>) -> Result<(), String> { write_json_file(&sessions_path(dir), items) }

fn sanitize_name(name: &str) -> String {
    let base = std::path::Path::new(name).file_name().and_then(|s| s.to_str()).unwrap_or("file.bin");
    let mut out: String = base.chars().map(|c| if c.is_ascii_alphanumeric() || c == '.' || c == '-' || c == '_' || c == ' ' { c } else { '_' }).collect();
    if out.trim().is_empty() { out = "file.bin".into(); }
    if out.len() > 120 { out.truncate(120); }
    out
}

fn emit_transfer_update(app: &tauri::AppHandle) {
    let _ = app.emit("mandala-pair-transfers", serde_json::json!({"updated": true, "ts": pair_now()}));
}

async fn pair_upload_session_create(State(state): State<PairState>, headers: HeaderMap, Query(query): Query<std::collections::HashMap<String, String>>, Json(body): Json<serde_json::Value>) -> impl IntoResponse {
    if !pair_token_ok(&state, &headers, &query) { return (StatusCode::UNAUTHORIZED, Json(serde_json::json!({"ok":false,"error":"Token tidak valid"}))); }
    let name = sanitize_name(body.get("name").and_then(|v| v.as_str()).unwrap_or("file.bin"));
    let total = body.get("size").and_then(|v| v.as_u64()).unwrap_or(0);
    let checksum = body.get("checksum").and_then(|v| v.as_str()).unwrap_or("").to_string();
    let mime = body.get("mime").and_then(|v| v.as_str()).unwrap_or("application/octet-stream").to_string();
    let encrypted = body.get("encrypted").and_then(|v| v.as_bool()).unwrap_or(false);
    let upload_id = uuid::Uuid::new_v4().to_string();
    let part_path = state.storage_dir.join(format!("{}.part", upload_id));
    if let Err(e) = std::fs::write(&part_path, []) { return (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({"ok":false,"error":e.to_string()}))); }
    let session = UploadSession { upload_id: upload_id.clone(), name, total, received: 0, checksum, mime, encrypted, created_at: pair_now(), updated_at: pair_now(), status: "uploading".into(), part_path: part_path.to_string_lossy().to_string() };
    let mut sessions = load_sessions(&state.storage_dir);
    sessions.retain(|s| s.upload_id != upload_id);
    sessions.push(session.clone());
    let _ = save_sessions(&state.storage_dir, &sessions);
    (StatusCode::OK, Json(serde_json::json!({"ok":true,"session":session})))
}

async fn pair_upload_session_status(State(state): State<PairState>, headers: HeaderMap, Query(query): Query<std::collections::HashMap<String, String>>, Path(id): Path<String>) -> impl IntoResponse {
    if !pair_token_ok(&state, &headers, &query) { return (StatusCode::UNAUTHORIZED, Json(serde_json::json!({"ok":false,"error":"Token tidak valid"}))); }
    let sessions = load_sessions(&state.storage_dir);
    if let Some(ses) = sessions.into_iter().find(|s| s.upload_id == id) {
        return (StatusCode::OK, Json(serde_json::json!({"ok":true,"session":ses})));
    }
    (StatusCode::NOT_FOUND, Json(serde_json::json!({"ok":false,"error":"Sesi upload tidak ditemukan"})))
}

async fn pair_upload_session_chunk(State(state): State<PairState>, headers: HeaderMap, Query(query): Query<std::collections::HashMap<String, String>>, Path(id): Path<String>, body: axum::body::Bytes) -> impl IntoResponse {
    if !pair_token_ok(&state, &headers, &query) { return (StatusCode::UNAUTHORIZED, Json(serde_json::json!({"ok":false,"error":"Token tidak valid"}))); }
    let offset = query.get("offset").and_then(|v| v.parse::<u64>().ok());
    let mut sessions = load_sessions(&state.storage_dir);
    let Some(idx) = sessions.iter().position(|s| s.upload_id == id) else { return (StatusCode::NOT_FOUND, Json(serde_json::json!({"ok":false,"error":"Sesi upload tidak ditemukan"}))); };
    if sessions[idx].status != "uploading" { return (StatusCode::CONFLICT, Json(serde_json::json!({"ok":false,"error":"Sesi upload sudah selesai/dibatalkan"}))); }
    let expected = sessions[idx].received;
    if let Some(off) = offset { if off != expected { return (StatusCode::CONFLICT, Json(serde_json::json!({"ok":false,"error":"Offset tidak cocok","expected":expected,"received":sessions[idx].received}))); } }
    let part_path = PathBuf::from(&sessions[idx].part_path);
    let mut file = match std::fs::OpenOptions::new().create(true).append(true).open(&part_path) { Ok(f)=>f, Err(e)=> return (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({"ok":false,"error":e.to_string()}))) };
    if let Err(e) = file.write_all(&body) { return (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({"ok":false,"error":e.to_string()}))); }
    sessions[idx].received = sessions[idx].received.saturating_add(body.len() as u64);
    sessions[idx].updated_at = pair_now();
    let _ = save_sessions(&state.storage_dir, &sessions);
    (StatusCode::OK, Json(serde_json::json!({"ok":true,"uploadId":id,"received":sessions[idx].received,"total":sessions[idx].total})))
}

async fn pair_upload_session_finish(State(state): State<PairState>, headers: HeaderMap, Query(query): Query<std::collections::HashMap<String, String>>, Path(id): Path<String>, Json(body): Json<serde_json::Value>) -> impl IntoResponse {
    if !pair_token_ok(&state, &headers, &query) { return (StatusCode::UNAUTHORIZED, Json(serde_json::json!({"ok":false,"error":"Token tidak valid"}))); }
    let mut sessions = load_sessions(&state.storage_dir);
    let Some(idx) = sessions.iter().position(|s| s.upload_id == id) else { return (StatusCode::NOT_FOUND, Json(serde_json::json!({"ok":false,"error":"Sesi upload tidak ditemukan"}))); };
    let mut ses = sessions[idx].clone();
    if let Some(cs) = body.get("checksum").and_then(|v| v.as_str()) { if !cs.is_empty() { ses.checksum = cs.to_string(); } }
    let final_name = sanitize_name(&ses.name);
    let file_id = uuid::Uuid::new_v4().to_string();
    let final_path = state.storage_dir.join(format!("{}_{}", file_id, final_name));
    let part_path = PathBuf::from(&ses.part_path);
    if let Err(e) = std::fs::rename(&part_path, &final_path) {
        // fallback copy
        if let Err(e2) = std::fs::copy(&part_path, &final_path).and_then(|_| std::fs::remove_file(&part_path)) {
            return (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({"ok":false,"error":format!("{} / {}", e, e2)})));
        }
    }
    let rec = TransferRecord { id: file_id.clone(), name: final_name, size: ses.received, checksum: ses.checksum.clone(), mime: ses.mime.clone(), created_at: pair_now(), from: body.get("from").and_then(|v| v.as_str()).unwrap_or("web").to_string(), encrypted: ses.encrypted, stored: true, path: final_path.to_string_lossy().to_string(), status: "received".into() };
    let mut transfers = load_transfers(&state.storage_dir);
    transfers.insert(0, rec.clone());
    if transfers.len() > 200 { transfers.truncate(200); }
    let _ = save_transfers(&state.storage_dir, &transfers);
    ses.status = "completed".into(); ses.updated_at = pair_now();
    sessions[idx] = ses;
    let _ = save_sessions(&state.storage_dir, &sessions);
    emit_transfer_update(&state.app);
    (StatusCode::OK, Json(serde_json::json!({"ok":true,"transfer":rec})))
}

async fn pair_upload_session_cancel(State(state): State<PairState>, headers: HeaderMap, Query(query): Query<std::collections::HashMap<String, String>>, Path(id): Path<String>) -> impl IntoResponse {
    if !pair_token_ok(&state, &headers, &query) { return (StatusCode::UNAUTHORIZED, Json(serde_json::json!({"ok":false,"error":"Token tidak valid"}))); }
    let mut sessions = load_sessions(&state.storage_dir);
    if let Some(idx) = sessions.iter().position(|s| s.upload_id == id) {
        let p = PathBuf::from(&sessions[idx].part_path);
        let _ = std::fs::remove_file(p);
        sessions[idx].status = "cancelled".into();
        sessions[idx].updated_at = pair_now();
        let _ = save_sessions(&state.storage_dir, &sessions);
        return (StatusCode::OK, Json(serde_json::json!({"ok":true})));
    }
    (StatusCode::NOT_FOUND, Json(serde_json::json!({"ok":false,"error":"Sesi upload tidak ditemukan"})))
}

async fn pair_transfers_list(State(state): State<PairState>, headers: HeaderMap, Query(query): Query<std::collections::HashMap<String, String>>) -> impl IntoResponse {
    if !pair_token_ok(&state, &headers, &query) { return (StatusCode::UNAUTHORIZED, Json(serde_json::json!({"ok":false,"error":"Token tidak valid"}))); }
    let transfers = load_transfers(&state.storage_dir);
    (StatusCode::OK, Json(serde_json::json!({"ok":true,"items":transfers})))
}
async fn pair_transfer_get(State(state): State<PairState>, headers: HeaderMap, Query(query): Query<std::collections::HashMap<String, String>>, Path(id): Path<String>) -> impl IntoResponse {
    if !pair_token_ok(&state, &headers, &query) { return (StatusCode::UNAUTHORIZED, Json(serde_json::json!({"ok":false,"error":"Token tidak valid"}))); }
    let transfers = load_transfers(&state.storage_dir);
    if let Some(t) = transfers.into_iter().find(|t| t.id == id) { return (StatusCode::OK, Json(serde_json::json!({"ok":true,"item":t}))); }
    (StatusCode::NOT_FOUND, Json(serde_json::json!({"ok":false,"error":"Transfer tidak ditemukan"})))
}
async fn pair_transfer_delete(State(state): State<PairState>, headers: HeaderMap, Query(query): Query<std::collections::HashMap<String, String>>, Path(id): Path<String>) -> impl IntoResponse {
    if !pair_token_ok(&state, &headers, &query) { return (StatusCode::UNAUTHORIZED, Json(serde_json::json!({"ok":false,"error":"Token tidak valid"}))); }
    let mut transfers = load_transfers(&state.storage_dir);
    if let Some(pos) = transfers.iter().position(|t| t.id == id) {
        let t = transfers.remove(pos);
        let _ = std::fs::remove_file(&t.path);
        let _ = save_transfers(&state.storage_dir, &transfers);
        emit_transfer_update(&state.app);
        return (StatusCode::OK, Json(serde_json::json!({"ok":true})));
    }
    (StatusCode::NOT_FOUND, Json(serde_json::json!({"ok":false,"error":"Transfer tidak ditemukan"})))
}
async fn pair_transfers_clear(State(state): State<PairState>, headers: HeaderMap, Query(query): Query<std::collections::HashMap<String, String>>) -> impl IntoResponse {
    if !pair_token_ok(&state, &headers, &query) { return (StatusCode::UNAUTHORIZED, Json(serde_json::json!({"ok":false,"error":"Token tidak valid"}))); }
    let transfers = load_transfers(&state.storage_dir);
    for t in &transfers { let _ = std::fs::remove_file(&t.path); }
    let _ = save_transfers(&state.storage_dir, &Vec::<TransferRecord>::new());
    emit_transfer_update(&state.app);
    (StatusCode::OK, Json(serde_json::json!({"ok":true})))
}

async fn pair_download(State(state): State<PairState>, headers: HeaderMap, Query(query): Query<std::collections::HashMap<String, String>>, Path(id): Path<String>) -> impl IntoResponse {
    if !pair_token_ok(&state, &headers, &query) { return (StatusCode::UNAUTHORIZED, "Token tidak valid").into_response(); }
    let transfers = load_transfers(&state.storage_dir);
    let Some(t) = transfers.into_iter().find(|t| t.id == id) else { return (StatusCode::NOT_FOUND, "Transfer tidak ditemukan").into_response(); };
    let data = match std::fs::read(&t.path) { Ok(d)=>d, Err(_)=> return (StatusCode::NOT_FOUND, "File tidak ditemukan").into_response() };
    let mut resp = axum::response::Response::new(axum::body::Body::from(data));
    let headers_mut = resp.headers_mut();
    headers_mut.insert(axum::http::header::CONTENT_TYPE, axum::http::HeaderValue::from_str(&t.mime).unwrap_or(axum::http::HeaderValue::from_static("application/octet-stream")));
    let disp = format!("attachment; filename=\"{}\"", t.name.replace('"', "_"));
    if let Ok(v) = axum::http::HeaderValue::from_str(&disp) { headers_mut.insert(axum::http::header::CONTENT_DISPOSITION, v); }
    headers_mut.insert("x-mandala-checksum", axum::http::HeaderValue::from_str(&t.checksum).unwrap_or(axum::http::HeaderValue::from_static("")));
    headers_mut.insert("x-mandala-encrypted", axum::http::HeaderValue::from_static(if t.encrypted { "1" } else { "0" }));
    resp
}

async fn native_pair_index(State(state): State<PairState>) -> axum::response::Html<String> {
    let html = r###"<!doctype html>
<html lang="id"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>Mandala Pair</title>
<style>
:root{color-scheme:dark;--bg:#08111f;--card:#101b2d;--muted:#93a4bd;--text:#e8eef8;--accent:#53d6c2;--line:#1f2f45;--bad:#ff7a7a;--good:#62d48f}
*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:linear-gradient(180deg,#07101d,#0b1626);color:var(--text);min-height:100vh;padding:16px}
.wrap{max-width:860px;margin:0 auto;display:grid;gap:14px}.card{background:rgba(16,27,45,.94);border:1px solid var(--line);border-radius:18px;padding:16px}
h1{margin:0;font-size:22px}p{margin:0;color:var(--muted);line-height:1.55}.row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.pill{display:inline-flex;gap:8px;align-items:center;padding:7px 10px;border-radius:999px;border:1px solid var(--line);background:#0b1524;font-size:12px;color:var(--muted)}
.dot{width:8px;height:8px;border-radius:999px;background:var(--bad)}.dot.ok{background:var(--good)}
input,button,textarea{font:inherit}textarea,input[type=text]{width:100%;background:#091321;color:var(--text);border:1px solid var(--line);border-radius:12px;padding:12px 13px;min-width:0}
textarea{min-height:96px;resize:vertical}button{border:0;border-radius:12px;padding:11px 14px;font-weight:700;cursor:pointer}
.primary{background:linear-gradient(135deg,#1aa786,#4fd4c2);color:#04251f}.ghost{background:#122038;color:var(--text);border:1px solid var(--line)}
.log{display:grid;gap:10px;max-height:45vh;overflow:auto}.msg{padding:12px;border-radius:14px;border:1px solid var(--line);background:#0b1524}
.meta{font-size:11px;color:var(--muted);margin-bottom:6px}.body{white-space:pre-wrap;word-break:break-word;font-size:14px;line-height:1.55}
a{color:var(--accent)}.file{display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap}
small{color:var(--muted)}
</style></head><body><div class="wrap">
  <div class="card" style="display:grid;gap:10px">
    <div class="row" style="justify-content:space-between"><div><h1>Mandala Pair</h1><p>Kirim teks/file antar perangkat di jaringan lokal (relay WebSocket mandiri).</p></div><div class="pill"><span id="dot" class="dot"></span><span id="status">Menghubungkan...</span></div></div>
    <small id="hint">Buka halaman ini di perangkat lain di jaringan yang sama. Token pair: <b id="tok"></b> (dibutuhkan untuk upload/download).</small>
  </div>
  <div class="card" style="display:grid;gap:10px">
    <label style="font-size:12px;color:var(--muted);font-weight:700">Pesan Teks</label>
    <textarea id="text" placeholder="Tulis pesan..."></textarea>
    <div class="row"><button class="primary" id="sendText">Kirim Teks</button><button class="ghost" id="clear">Bersihkan Log</button></div>
  </div>
  <div class="card" style="display:grid;gap:10px">
    <label style="font-size:12px;color:var(--muted);font-weight:700">Kirim File (upload resumable + checksum + inbox)</label>
    <input id="file" type="file" multiple />
    <label style="display:inline-flex;gap:8px;align-items:center;font-size:13px;color:var(--muted)"><input id="e2ee" type="checkbox" checked /> Enkripsi E2EE (AES-GCM, kunci dari token pair)</label>
    <div class="row"><button class="primary" id="sendFile">Kirim File</button><small id="fileInfo">Upload bertahap (chunk 512 KB), bisa lanjut saat gangguan, checksum SHA-256.</small></div>
  </div>
  <div class="card" style="display:grid;gap:10px">
    <div class="row" style="justify-content:space-between"><strong style="font-size:14px">Aktivitas</strong><small id="count">0 item</small></div>
    <div id="log" class="log"></div>
  </div>
</div>
<div class="card" style="display:grid;gap:10px">
  <div class="row" style="justify-content:space-between"><strong style="font-size:14px">Inbox / Riwayat Transfer</strong><div class="row"><button class="ghost" id="refreshInbox">Refresh</button><button class="ghost" id="clearInbox">Hapus Semua</button></div></div>
  <div id="inbox" class="log"></div>
</div>
<script>
const TOKEN='__PAIR_TOKEN__'; try{ const _t=document.getElementById('tok'); if(_t) _t.textContent=TOKEN; }catch(_){ }
const logEl=document.getElementById('log'); const statusEl=document.getElementById('status'); const dot=document.getElementById('dot'); const countEl=document.getElementById('count');
const inboxEl=document.getElementById('inbox');
let ws, items=0;
function add(meta, body, html){ items++; countEl.textContent=items+' item'; const d=document.createElement('div'); d.className='msg'; const m=document.createElement('div'); m.className='meta'; m.textContent=meta; const b=document.createElement('div'); b.className='body'; if(html) b.innerHTML=html; else b.textContent=body; d.append(m,b); logEl.prepend(d); }
function setStatus(ok, text){ statusEl.textContent=text; dot.className='dot'+(ok?' ok':''); }
function esc(s){ return String(s||'').replace(/[&<>"']/g, c=>({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c])); }
async function sha256Hex(buf){ const hash=await crypto.subtle.digest('SHA-256', buf); return Array.from(new Uint8Array(hash)).map(b=>b.toString(16).padStart(2,'0')).join(''); }
async function deriveKey(token, saltBytes){ const enc=new TextEncoder(); const base=await crypto.subtle.importKey('raw', enc.encode(token), 'PBKDF2', false, ['deriveKey']); return crypto.subtle.deriveKey({name:'PBKDF2', salt:saltBytes, iterations:100000, hash:'SHA-256'}, base, {name:'AES-GCM', length:256}, false, ['encrypt','decrypt']); }
async function encryptBuf(buf, token){ const salt=crypto.getRandomValues(new Uint8Array(16)); const iv=crypto.getRandomValues(new Uint8Array(12)); const key=await deriveKey(token,salt); const ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM', iv}, key, buf)); const out=new Uint8Array(1+salt.length+iv.length+ct.length); out[0]=1; out.set(salt,1); out.set(iv,1+salt.length); out.set(ct,1+salt.length+iv.length); return out.buffer; }
async function maybeDecryptBlob(blob, token, encrypted){ if(!encrypted) return blob; const buf=new Uint8Array(await blob.arrayBuffer()); if(buf.length < 30 || buf[0]!==1) return blob; const salt=buf.slice(1,17); const iv=buf.slice(17,29); const ct=buf.slice(29); const key=await deriveKey(token,salt); const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv}, key, ct); return new Blob([pt]); }
async function uploadWithProgress(file, encrypted){
  const raw = await file.arrayBuffer();
  const checksum = await sha256Hex(raw);
  const payloadBuf = encrypted ? await encryptBuf(raw, TOKEN) : raw;
  const mime = encrypted ? 'application/octet-stream' : (file.type||'application/octet-stream');
  const name = encrypted ? (file.name + '.enc') : file.name;
  // resumable session
  const create = await fetch('/upload/session?token='+encodeURIComponent(TOKEN), {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({name, size: payloadBuf.byteLength, checksum, mime, encrypted})}).then(r=>r.json());
  if(!create.ok) throw new Error(create.error||'Gagal membuat sesi upload');
  const id = create.session.uploadId;
  let offset = 0; const chunkSize = 512*1024; const total = payloadBuf.byteLength;
  while(offset < total){
    const end = Math.min(total, offset+chunkSize);
    const chunk = payloadBuf.slice(offset,end);
    let attempt=0; let ok=false; let lastErr='';
    while(attempt < 3 && !ok){
      try{
        const r = await fetch('/upload/session/'+encodeURIComponent(id)+'?token='+encodeURIComponent(TOKEN)+'&offset='+offset, {method:'PUT', body:chunk});
        const j = await r.json();
        if(!j.ok) throw new Error(j.error||('HTTP '+r.status));
        offset = j.received; ok=true;
        const pct = total? Math.floor((offset/total)*100):100;
        statusEl.textContent = 'Upload '+pct+'%'; dot.className='dot ok';
      }catch(e){ attempt++; lastErr=e.message||String(e); await new Promise(res=>setTimeout(res, 400*attempt)); }
    }
    if(!ok) throw new Error('Resume gagal: '+lastErr);
  }
  const fin = await fetch('/upload/session/'+encodeURIComponent(id)+'/finish?token='+encodeURIComponent(TOKEN), {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({checksum, from:'web-ui'})}).then(r=>r.json());
  if(!fin.ok) throw new Error(fin.error||'Gagal finalize upload');
  return fin.transfer;
}
async function loadInbox(){
  try{
    const r = await fetch('/transfers?token='+encodeURIComponent(TOKEN));
    const j = await r.json();
    if(!j.ok){ inboxEl.innerHTML='<div class="msg"><div class="body">Gagal memuat inbox: '+esc(j.error||'')+'</div></div>'; return; }
    const items = j.items||[];
    inboxEl.innerHTML = items.length? '' : '<div class="msg"><div class="body">Belum ada file diterima.</div></div>';
    for(const it of items){
      const d=document.createElement('div'); d.className='msg';
      const meta=document.createElement('div'); meta.className='meta'; meta.textContent=new Date(it.createdAt||Date.now()).toLocaleString()+' • '+(it.encrypted?'terenkripsi':'plain')+' • '+(it.status||'');
      const body=document.createElement('div'); body.className='body';
      const row=document.createElement('div'); row.className='file';
      const left=document.createElement('div'); left.innerHTML='<strong>'+esc(it.name)+'</strong><br><small>'+Math.round((it.size||0)/1024)+' KB • checksum: '+esc((it.checksum||'-').slice(0,16))+(it.checksum? '...' : '')+'</small>';
      const actions=document.createElement('div'); actions.className='row';
      const dl=document.createElement('button'); dl.textContent=it.encrypted?'Download (Decrypt)':'Download'; dl.className='ghost'; dl.style.padding='8px 10px'; dl.onclick=async()=>{ try{ dl.textContent='...'; const r=await fetch('/download/'+encodeURIComponent(it.id)+'?token='+encodeURIComponent(TOKEN)); if(!r.ok) throw new Error('HTTP '+r.status); let blob=await r.blob(); if(it.encrypted){ blob=await maybeDecryptBlob(blob, TOKEN, true); } const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download=(it.name||'file.bin').replace(/\.enc$/,''); document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),1500); dl.textContent=it.encrypted?'Download (Decrypt)':'Download'; }catch(e){ alert('Gagal download: '+(e.message||e)); dl.textContent=it.encrypted?'Download (Decrypt)':'Download'; } };
      const del=document.createElement('button'); del.className='ghost'; del.textContent='Hapus'; del.onclick=async()=>{ await fetch('/transfers/'+encodeURIComponent(it.id)+'?token='+encodeURIComponent(TOKEN),{method:'DELETE'}); loadInbox(); };
      actions.append(dl,del); row.append(left,actions); body.append(row); d.append(meta,body); inboxEl.appendChild(d);
    }
  }catch(e){ inboxEl.innerHTML='<div class="msg"><div class="body">Error inbox: '+esc(e.message||String(e))+'</div></div>'; }
}
function connect(){ const proto=location.protocol==='https:'?'wss':'ws'; ws=new WebSocket(proto+'://'+location.host+'/ws?token='+encodeURIComponent(TOKEN)); setStatus(false,'Menghubungkan...');
  ws.onopen=()=>{ setStatus(true,'Terhubung'); loadInbox(); };
  ws.onclose=()=>{ setStatus(false,'Terputus - reconnect...'); setTimeout(connect,1500); };
  ws.onerror=()=>setStatus(false,'Error koneksi');
  ws.onmessage=async (ev)=>{
    if(typeof ev.data==='string'){
      try{ const msg=JSON.parse(ev.data);
        if(msg.type==='text'){ add('Pesan masuk • '+new Date().toLocaleTimeString(), msg.text||''); return; }
        if(msg.type==='transfer-received'){ add('Transfer diterima', (msg.name||'file')+' tersimpan di inbox.'); loadInbox(); return; }
        if(msg.type==='mandala-pair-ready'){ add('Sistem', 'Terhubung. ID: '+(msg.clientId||'-')+' • token aktif'); return; }
        if(msg.type==='mandala-pair-busy'){ add('Sistem', 'Server penuh.'); return; }
      }catch(_){ }
      add('Pesan masuk • '+new Date().toLocaleTimeString(), String(ev.data));
    }
  };
}
connect();
document.getElementById('sendText').onclick=()=>{ const t=document.getElementById('text').value.trim(); if(!t) return; if(!ws||ws.readyState!==1){ add('Sistem','Belum terhubung.'); return; } ws.send(JSON.stringify({type:'text',text:t,ts:Date.now()})); add('Terkirim • '+new Date().toLocaleTimeString(), t); document.getElementById('text').value=''; };
document.getElementById('clear').onclick=()=>{ logEl.innerHTML=''; items=0; countEl.textContent='0 item'; };
document.getElementById('refreshInbox').onclick=loadInbox;
document.getElementById('clearInbox').onclick=async()=>{ await fetch('/transfers?token='+encodeURIComponent(TOKEN),{method:'DELETE'}); loadInbox(); };
document.getElementById('sendFile').onclick=async()=>{ const inp=document.getElementById('file'); const files=Array.from(inp.files||[]); if(!files.length) return; const encrypted=document.getElementById('e2ee')?.checked;
  for(const f of files){
    try{
      add('Upload', 'Mulai: '+f.name+' ('+Math.round(f.size/1024)+' KB)'+(encrypted?' • E2EE':''));
      const rec = await uploadWithProgress(f, !!encrypted);
      add('Upload selesai • '+new Date().toLocaleTimeString(), f.name+' tersimpan. Checksum: '+((rec&&rec.checksum)||'-'));
      if(ws && ws.readyState===1) ws.send(JSON.stringify({type:'transfer-received', name:rec?.name||f.name, id:rec?.id, size:rec?.size||f.size}));
      loadInbox();
    }catch(e){ add('Upload gagal', f.name+': '+(e.message||String(e))); }
  }
  inp.value=''; setStatus(true,'Terhubung');
};
</script></body></html>"###;
    axum::response::Html(html.replace("__PAIR_TOKEN__", &state.token))
}

async fn native_pair_info(State(state): State<PairState>) -> impl IntoResponse {
    let port = PAIR_RUNTIME.get().and_then(|store| store.lock().ok()).and_then(|guard| guard.as_ref().map(|runtime| runtime.port)).unwrap_or(0);
    Json(pair_info(port, &state.token))
}

async fn pair_upload(State(state): State<PairState>, headers: HeaderMap, Query(query): Query<std::collections::HashMap<String, String>>, mut multipart: Multipart) -> impl IntoResponse {
    if !pair_token_ok(&state, &headers, &query) { return (StatusCode::UNAUTHORIZED, Json(serde_json::json!({"ok":false,"error":"Token tidak valid"}))); }
    let mut saved: Vec<TransferRecord> = Vec::new();
    let mut total_bytes: u64 = 0;
    while let Ok(Some(field)) = multipart.next_field().await {
        let name = sanitize_name(field.file_name().unwrap_or("file.bin"));
        let mime = field.content_type().unwrap_or("application/octet-stream").to_string();
        let encrypted = headers.get("x-mandala-encrypted").and_then(|v| v.to_str().ok()) == Some("1") || query.get("encrypted").map(|v| v=="1" || v=="true").unwrap_or(false);
        let checksum = headers.get("x-mandala-checksum").and_then(|v| v.to_str().ok()).unwrap_or("").to_string();
        let file_id = uuid::Uuid::new_v4().to_string();
        let final_path = state.storage_dir.join(format!("{}_{}", file_id, name));
        let mut out = match std::fs::File::create(&final_path) { Ok(f)=>f, Err(e)=> return (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({"ok":false,"error":e.to_string()}))) };
        let mut field = field;
        let mut size: u64 = 0;
        while let Ok(Some(chunk)) = field.chunk().await {
            size = size.saturating_add(chunk.len() as u64);
            total_bytes = total_bytes.saturating_add(chunk.len() as u64);
            if total_bytes > 512 * 1024 * 1024 { let _ = std::fs::remove_file(&final_path); return (StatusCode::PAYLOAD_TOO_LARGE, Json(serde_json::json!({"ok":false,"error":"Total upload melebihi 512 MiB"}))); }
            if let Err(e) = out.write_all(&chunk) { let _ = std::fs::remove_file(&final_path); return (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({"ok":false,"error":e.to_string()}))); }
        }
        let rec = TransferRecord { id: file_id.clone(), name, size, checksum, mime, created_at: pair_now(), from: "upload".into(), encrypted, stored: true, path: final_path.to_string_lossy().to_string(), status: "received".into() };
        saved.push(rec);
    }
    let mut transfers = load_transfers(&state.storage_dir);
    for rec in saved.iter().rev() { transfers.insert(0, rec.clone()); }
    if transfers.len() > 200 { transfers.truncate(200); }
    let _ = save_transfers(&state.storage_dir, &transfers);
    emit_transfer_update(&state.app);
    (StatusCode::OK, Json(serde_json::json!({"ok": true, "stored": true, "files": saved.len(), "bytes": total_bytes, "items": saved, "message":"File diterima dan disimpan di inbox."})))
}

async fn pair_ws(ws: WebSocketUpgrade, State(state): State<PairState>, Query(query): Query<std::collections::HashMap<String, String>>) -> impl IntoResponse {
    let token = query.get("token").cloned().unwrap_or_default();
    if token != state.token {
        return (StatusCode::UNAUTHORIZED, "Token tidak valid").into_response();
    }
    ws.on_upgrade(move |socket| pair_socket(socket, state)).into_response()
}

async fn pair_socket(mut socket: WebSocket, state: PairState) {
    let mut rx = state.events.subscribe();
    let client_id = uuid::Uuid::new_v4().to_string();
    let runtime = PAIR_RUNTIME.get().and_then(|s| s.lock().ok()).and_then(|g| g.clone());
    if let Some(runtime) = &runtime {
        let current = runtime.clients.load(std::sync::atomic::Ordering::Relaxed);
        if current >= runtime.max_clients {
            let _ = socket.send(Message::Text(serde_json::json!({"type":"mandala-pair-busy","maxClients":runtime.max_clients}).to_string().into())).await;
            let _ = socket.send(Message::Close(None)).await;
            return;
        }
        runtime.clients.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        let _ = state.app.emit("mandala-pair-status", serde_json::json!({"running": true, "clients": current + 1, "port": runtime.port}));
    }
    let _guard = ClientGuard { runtime: runtime.clone(), app: state.app.clone() };
    let _ = socket.send(Message::Text(serde_json::json!({"type":"mandala-pair-ready","clientId":client_id}).to_string().into())).await;
    loop {
        tokio::select! {
            incoming = socket.recv() => {
                match incoming {
                    Some(Ok(Message::Text(text))) => {
                        let message = text.to_string();
                        if message.len() <= 1_048_576 { let _ = state.events.send(PairEvent { sender: client_id.clone(), payload: PairPayload::Text(message) }); }
                    }
                    Some(Ok(Message::Binary(bytes))) => {
                        if bytes.len() <= 1_048_576 { let _ = state.events.send(PairEvent { sender: client_id.clone(), payload: PairPayload::Binary(bytes.to_vec()) }); }
                    }
                    Some(Ok(Message::Close(_))) | None => break,
                    _ => {}
                }
            }
            event = rx.recv() => {
                if let Ok(event) = event {
                    if event.sender != client_id {
                        let message = match event.payload {
                            PairPayload::Text(text) => Message::Text(text.into()),
                            PairPayload::Binary(bytes) => Message::Binary(bytes.into()),
                        };
                        if socket.send(message).await.is_err() { break; }
                    }
                }
            }
        }
    }
}

struct ClientGuard { runtime: Option<Arc<PairRuntime>>, app: tauri::AppHandle }
impl Drop for ClientGuard {
    fn drop(&mut self) {
        if let Some(runtime) = &self.runtime {
            let clients = runtime.clients.fetch_sub(1, std::sync::atomic::Ordering::Relaxed).saturating_sub(1);
            let _ = self.app.emit("mandala-pair-status", serde_json::json!({"running": true, "clients": clients, "port": runtime.port}));
        }
    }
}

fn pair_info(port: u16, token: &str) -> PairInfo {
    let mut urls = Vec::new();
    if let Ok(addrs) = local_ip_address::list_afinet_netifas() {
        for (_, ip) in addrs { if ip.is_ipv4() && !ip.is_loopback() { urls.push(format!("http://{ip}:{port}")); } }
    }
    let primary_url = urls.first().cloned().unwrap_or_else(|| format!("http://127.0.0.1:{port}"));
    PairInfo {
        name: "Mandala Pair".into(),
        version: env!("CARGO_PKG_VERSION").into(),
        host: primary_url.clone(),
        port,
        ws_url: primary_url.replacen("http://", "ws://", 1) + "/ws",
        primary_url,
        urls,
        https_required: false,
        token: token.to_string(),
    }
}
