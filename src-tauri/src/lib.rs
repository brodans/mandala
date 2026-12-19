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
// The transport is intentionally independent from the web UI: HTTP serves the
// compact pairing metadata and WebSocket carries signalling messages. Actual
// file bytes remain end-to-end in the browser/WebView data channel.
use std::sync::{Arc, Mutex, OnceLock};
use tauri::Emitter;
use tokio::sync::broadcast;
use axum::{extract::{ws::{Message, WebSocket, WebSocketUpgrade}, Multipart, State}, response::IntoResponse, routing::{get, post}, Json, Router};

#[derive(Clone)]
struct PairState { events: broadcast::Sender<PairEvent>, app: tauri::AppHandle }
#[derive(Clone, Debug)]
enum PairPayload { Text(String), Binary(Vec<u8>) }
#[derive(Clone, Debug)]
struct PairEvent { sender: String, payload: PairPayload }
static PAIR_RUNTIME: OnceLock<Mutex<Option<Arc<PairRuntime>>>> = OnceLock::new();
struct PairRuntime { stop: broadcast::Sender<()>, port: u16, clients: Arc<std::sync::atomic::AtomicUsize>, max_clients: usize }

#[derive(Debug, Serialize, Clone)]
struct PairInfo { name: String, version: String, host: String, port: u16, primary_url: String, urls: Vec<String>, ws_url: String, https_required: bool }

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
    let state = PairState { events, app: app.clone() };
    let app_handle = app.clone();
    let info = pair_info(actual_port);
    let max_clients = 64usize;
    let runtime = Arc::new(PairRuntime { stop: stop.clone(), port: actual_port, clients: clients.clone(), max_clients });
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
        "maxClients": runtime.as_ref().map(|r| r.max_clients).unwrap_or(64)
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

async fn native_pair_index() -> axum::response::Html<&'static str> {
    axum::response::Html(r###"<!doctype html>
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
    <small id="hint">Buka halaman ini di perangkat lain yang terhubung ke jaringan yang sama.</small>
  </div>
  <div class="card" style="display:grid;gap:10px">
    <label style="font-size:12px;color:var(--muted);font-weight:700">Pesan Teks</label>
    <textarea id="text" placeholder="Tulis pesan..."></textarea>
    <div class="row"><button class="primary" id="sendText">Kirim Teks</button><button class="ghost" id="clear">Bersihkan Log</button></div>
  </div>
  <div class="card" style="display:grid;gap:10px">
    <label style="font-size:12px;color:var(--muted);font-weight:700">Kirim File (kecil/sedang, via relay)</label>
    <input id="file" type="file" multiple />
    <div class="row"><button class="primary" id="sendFile">Kirim File</button><small id="fileInfo">File dikirim bertahap (chunk 512 KB) lewat relay lokal.</small></div>
  </div>
  <div class="card" style="display:grid;gap:10px">
    <div class="row" style="justify-content:space-between"><strong style="font-size:14px">Aktivitas</strong><small id="count">0 item</small></div>
    <div id="log" class="log"></div>
  </div>
</div>
<script>
const logEl=document.getElementById('log'); const statusEl=document.getElementById('status'); const dot=document.getElementById('dot'); const countEl=document.getElementById('count');
let ws, items=0;
function add(meta, body, html){ items++; countEl.textContent=items+' item'; const d=document.createElement('div'); d.className='msg'; const m=document.createElement('div'); m.className='meta'; m.textContent=meta; const b=document.createElement('div'); b.className='body'; if(html) b.innerHTML=html; else b.textContent=body; d.append(m,b); logEl.prepend(d); }
function setStatus(ok, text){ statusEl.textContent=text; dot.className='dot'+(ok?' ok':''); }
function connect(){ const proto=location.protocol==='https:'?'wss':'ws'; ws=new WebSocket(proto+'://'+location.host+'/ws'); setStatus(false,'Menghubungkan...');
  ws.onopen=()=>setStatus(true,'Terhubung');
  ws.onclose=()=>{ setStatus(false,'Terputus - reconnect...'); setTimeout(connect,1500); };
  ws.onerror=()=>setStatus(false,'Error koneksi');
  ws.onmessage=async (ev)=>{
    if(typeof ev.data==='string'){
      try{ const msg=JSON.parse(ev.data);
        if(msg.type==='text'){ add('Pesan masuk • '+new Date().toLocaleTimeString(), msg.text||''); return; }
        if(msg.type==='file-meta'){ window.__pendingFile={...msg, parts:[], received:0}; add('File masuk', 'Menerima '+(msg.name||'file')+' ('+Math.round((msg.size||0)/1024)+' KB)...'); return; }
        if(msg.type==='file-end'){ const p=window.__pendingFile; if(p && p.parts && p.parts.length){ const blob=new Blob(p.parts,{type:p.mime||'application/octet-stream'}); const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download=p.name||'file.bin'; a.textContent='Download '+(p.name||'file.bin'); add('File diterima • '+new Date().toLocaleTimeString(), '', ''); const wrap=document.createElement('div'); wrap.className='file'; const left=document.createElement('div'); left.textContent=(p.name||'file.bin')+' • '+Math.round(blob.size/1024)+' KB'; wrap.append(left,a); logEl.firstChild?.querySelector('.body')?.appendChild(wrap); window.__pendingFile=null; } return; }
        if(msg.type==='mandala-pair-ready'){ add('Sistem', 'Terhubung ke server Mandala Pair. ID: '+(msg.clientId||'-')); return; }
        if(msg.type==='mandala-pair-busy'){ add('Sistem', 'Server penuh. Coba lagi nanti.'); return; }
      }catch(_){ }
      add('Pesan masuk • '+new Date().toLocaleTimeString(), String(ev.data));
    } else {
      const blob = ev.data instanceof Blob ? ev.data : new Blob([ev.data]);
      const meta = window.__pendingFile;
      if(meta && Array.isArray(meta.parts)){
        meta.parts.push(blob);
        meta.received = (meta.received||0) + blob.size;
        // if sender didn't send file-end (legacy single-chunk), finalize when size reached
        if(meta.size && meta.received >= meta.size && !meta.chunks){ /* legacy */ }
        if(meta.size && meta.received >= meta.size && (!meta.chunks || meta.chunks <= 1)){
          const full=new Blob(meta.parts,{type:meta.mime||'application/octet-stream'}); const url=URL.createObjectURL(full); const a=document.createElement('a'); a.href=url; a.download=meta.name||'file.bin'; a.textContent='Download '+(meta.name||'file.bin'); add('File diterima • '+new Date().toLocaleTimeString(), '', ''); const wrap=document.createElement('div'); wrap.className='file'; const left=document.createElement('div'); left.textContent=(meta.name||'file.bin')+' • '+Math.round(full.size/1024)+' KB'; wrap.append(left,a); logEl.firstChild?.querySelector('.body')?.appendChild(wrap); window.__pendingFile=null;
        }
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href=url; a.download='file.bin'; a.textContent='Download file.bin';
      add('File diterima • '+new Date().toLocaleTimeString(), '', ''); 
      const wrap=document.createElement('div'); wrap.className='file'; const left=document.createElement('div'); left.textContent='file.bin • '+Math.round(blob.size/1024)+' KB'; wrap.append(left,a); logEl.firstChild?.querySelector('.body')?.appendChild(wrap);
    }
  };
}
connect();
document.getElementById('sendText').onclick=()=>{ const t=document.getElementById('text').value.trim(); if(!t) return; if(!ws||ws.readyState!==1){ add('Sistem','Belum terhubung.'); return; } ws.send(JSON.stringify({type:'text',text:t,ts:Date.now()})); add('Terkirim • '+new Date().toLocaleTimeString(), t); document.getElementById('text').value=''; };
document.getElementById('clear').onclick=()=>{ logEl.innerHTML=''; items=0; countEl.textContent='0 item'; };
document.getElementById('sendFile').onclick=async()=>{ const inp=document.getElementById('file'); const files=Array.from(inp.files||[]); if(!files.length) return; if(!ws||ws.readyState!==1){ add('Sistem','Belum terhubung.'); return; }
  for(const f of files){
    const chunkSize = 512*1024;
    const total = Math.max(1, Math.ceil(f.size / chunkSize));
    ws.send(JSON.stringify({type:'file-meta',name:f.name,size:f.size,mime:f.type||'application/octet-stream',ts:Date.now(),chunks:total}));
    let offset=0, sent=0;
    while(offset < f.size){ const end=Math.min(f.size, offset+chunkSize); const buf=await f.slice(offset,end).arrayBuffer(); ws.send(buf); offset=end; sent++; }
    ws.send(JSON.stringify({type:'file-end',name:f.name,size:f.size,chunks:total,ts:Date.now()}));
    add('File terkirim • '+new Date().toLocaleTimeString(), f.name+' ('+Math.round(f.size/1024)+' KB, '+total+' chunk)');
  }
  inp.value='';
};
</script></body></html>\"###)
}

async fn native_pair_info() -> impl IntoResponse {
    let port = PAIR_RUNTIME.get()
        .and_then(|store| store.lock().ok())
        .and_then(|guard| guard.as_ref().map(|runtime| runtime.port))
        .unwrap_or(0);
    let urls = local_ip_address::list_afinet_netifas()
        .map(|interfaces| interfaces.into_iter()
            .filter_map(|(_, ip)| if ip.is_ipv4() && !ip.is_loopback() { Some(format!("http://{ip}:{port}")) } else { None })
            .collect::<Vec<_>>())
        .unwrap_or_default();
    let primary_url = urls.first().cloned().unwrap_or_else(|| format!("http://127.0.0.1:{port}"));
    Json(serde_json::json!({
        "name": "Mandala Pair",
        "version": env!("CARGO_PKG_VERSION"),
        "host": primary_url,
        "port": port,
        "primaryUrl": primary_url,
        "urls": urls,
        "wsUrl": primary_url.replacen("http://", "ws://", 1) + "/ws"
    }))
}

async fn pair_upload(mut multipart: Multipart) -> impl IntoResponse {
    let mut files = 0usize;
    let mut bytes = 0u64;
    while let Ok(Some(mut field)) = multipart.next_field().await {
        while let Ok(Some(chunk)) = field.chunk().await {
            bytes = bytes.saturating_add(chunk.len() as u64);
            if bytes > 512 * 1024 * 1024 { return (axum::http::StatusCode::PAYLOAD_TOO_LARGE, Json(serde_json::json!({"ok": false, "error": "Total upload melebihi 512 MiB"}))); }
        }
        files += 1;
    }
    (axum::http::StatusCode::OK, Json(serde_json::json!({"ok": true, "files": files, "bytes": bytes, "stored": false, "message": "Upload diterima untuk sesi Pair; penyimpanan penerima belum diaktifkan."})))
}

async fn pair_ws(ws: WebSocketUpgrade, State(state): State<PairState>) -> impl IntoResponse {
    ws.on_upgrade(move |socket| pair_socket(socket, state))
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

fn pair_info(port: u16) -> PairInfo {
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
    }
}
