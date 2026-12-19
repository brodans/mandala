import { useEffect, useMemo, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Download, FileUp, Globe, KeyRound, Play, Plus, ShieldCheck, Square, Trash2, Upload } from 'lucide-react';
import { PageHeader, SectionCard, Metric, EmptyState, Chip, InfoNote } from '../components/ui';
import CustomSelect from '../components/CustomSelect';
import * as bridge from '../lib/bridge';
import type { VpnProfile } from '../types';
import { showConfirm, showAlert } from '../lib/uiDialog';
import { notify } from '../lib/notifications';

const KEY = 'mandala_vpn_profiles_v1';
const KEY_SELECTED = 'mandala_vpn_selected_v1';

function uid() { return Math.random().toString(36).slice(2, 10); }

function loadProfiles(): VpnProfile[] {
  try { const raw = localStorage.getItem(KEY); if (!raw) return []; const arr = JSON.parse(raw); return Array.isArray(arr) ? arr : []; } catch { return []; }
}
function saveProfiles(items: VpnProfile[]) {
  try { localStorage.setItem(KEY, JSON.stringify(items.slice(0, 100))); } catch {}
}

async function parseOvpn(name: string, config: string): Promise<VpnProfile> {
  // Prefer Rust parser when running in Tauri
  try {
    const hasTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in (window as any) || '__TAURI__' in (window as any));
    if (hasTauri) {
      const r = await invoke<any>('parse_vpn_config', { name, config });
      return {
        id: uid(),
        name: String(r?.name || name.replace(/\.ovpn$/i, '') || r?.server || 'VPN'),
        server: String(r?.server || 'unknown'),
        port: Number(r?.port || 1194),
        proto: (String(r?.proto || 'udp').toLowerCase() === 'tcp' ? 'tcp' : 'udp'),
        cipher: r?.cipher ? String(r.cipher) : undefined,
        dev: r?.dev ? String(r.dev) : undefined,
        remotes: Array.isArray(r?.remotes) ? r.remotes.map((x:any)=>String(x)) : undefined,
        hasAuth: !!r?.has_auth,
        config,
        createdAt: Date.now(),
      };
    }
  } catch {}
  const remote = config.match(/^\s*remote\s+([^\s#]+)\s+(\d+)?/mi);
  const proto = config.match(/^\s*proto\s+(udp|tcp)/mi);
  const port = config.match(/^\s*port\s+(\d+)/mi);
  const server = remote?.[1] || 'unknown';
  const p = Number(remote?.[2] || port?.[1] || 1194);
  return {
    id: uid(),
    name: name.replace(/\.ovpn$/i, '') || server,
    server,
    port: Number.isFinite(p) ? p : 1194,
    proto: (proto?.[1]?.toLowerCase() === 'tcp' ? 'tcp' : 'udp'),
    config,
    createdAt: Date.now(),
  };
}

function fmtBytes(n: number) {
  if (!Number.isFinite(n) || n <= 0) return '0 B';
  const u = ['B','KB','MB','GB','TB'];
  let v = n; let i = 0;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return `${v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)} ${u[i]}`;
}
function fmtDur(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); const ss = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2,'0')}:${String(ss).padStart(2,'0')}` : `${m}:${String(ss).padStart(2,'0')}`;
}

export default function VpnTab() {
  const [profiles, setProfiles] = useState<VpnProfile[]>(() => loadProfiles());
  const [selectedId, setSelectedId] = useState<string>(() => { try { return localStorage.getItem(KEY_SELECTED) || ''; } catch { return ''; } });
  const [status, setStatus] = useState(() => bridge.vpnGetStatus());
  const [logs, setLogs] = useState<string[]>(() => ['VPN siap.']);
  const [name, setName] = useState('');
  const [server, setServer] = useState('');
  const [port, setPort] = useState(1194);
  const [proto, setProto] = useState<'udp' | 'tcp'>('udp');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [configText, setConfigText] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const selected = useMemo(() => profiles.find(p => p.id === selectedId) || profiles[0] || null, [profiles, selectedId]);

  useEffect(() => { saveProfiles(profiles); }, [profiles]);
  useEffect(() => { try { localStorage.setItem(KEY_SELECTED, selectedId); } catch {} }, [selectedId]);
  useEffect(() => {
    if (!selectedId && profiles[0]) setSelectedId(profiles[0].id);
  }, [profiles, selectedId]);

  useEffect(() => {
    const id = window.setInterval(() => {
      const s = bridge.vpnGetStatus();
      setStatus(s);
    }, 1500);
    return () => window.clearInterval(id);
  }, []);

  const pushLog = (msg: string) => setLogs(prev => [`${new Date().toLocaleTimeString('id-ID')} — ${msg}`, ...prev].slice(0, 100));

  const addManual = async () => {
    const srv = server.trim();
    const pPort = Math.max(1, Math.min(65535, Number(port) || 1194));
    if (!srv) { showAlert('Isi alamat server VPN terlebih dahulu.', { title: 'Server Kosong' }); return; }
    // Prefer Rust validation in Tauri runtime
    try {
      const hasTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in (window as any) || '__TAURI__' in (window as any));
      if (hasTauri) {
        await invoke('validate_vpn_profile', { server: srv, port: pPort, proto });
      }
    } catch (e: any) {
      showAlert(String(e?.message || e || 'Profil VPN tidak valid'), { title: 'Validasi Gagal' });
      return;
    }
    const p: VpnProfile = {
      id: uid(),
      name: name.trim() || srv,
      server: srv,
      port: pPort,
      proto,
      username: username.trim() || undefined,
      password: password || undefined,
      config: configText.trim() || undefined,
      createdAt: Date.now(),
    };
    setProfiles(prev => [p, ...prev]);
    setSelectedId(p.id);
    setName(''); setServer(''); setPort(1194); setProto('udp'); setUsername(''); setPassword(''); setConfigText('');
    pushLog(`Profil VPN ditambahkan: ${p.name}`);
    notify('Profil VPN Disimpan', `${p.name} (${p.server}:${p.port}/${p.proto})`).catch(() => {});
  };

  const importFile = async (file: File) => {
    const text = await file.text();
    const p = await parseOvpn(file.name, text);
    setProfiles(prev => [p, ...prev]);
    setSelectedId(p.id);
    pushLog(`Config diimpor: ${file.name}`);
    notify('Config VPN Diimpor', `${p.name} (${p.server}:${p.port}/${p.proto})`).catch(() => {});
  };

  const removeProfile = async (id: string) => {
    const p = profiles.find(x => x.id === id);
    const ok = await showConfirm(`Hapus profil VPN "${p?.name || 'ini'}"?`, { title: 'Hapus Profil VPN', confirmText: 'Hapus', cancelText: 'Batal', tone: 'danger' });
    if (!ok) return;
    setProfiles(prev => prev.filter(x => x.id !== id));
    if (selectedId === id) setSelectedId('');
    pushLog(`Profil dihapus: ${p?.name || id}`);
  };

  const connect = () => {
    if (!selected) { showAlert('Pilih atau buat profil VPN dulu.', { title: 'Profil Belum Ada' }); return; }
    if (!bridge.isNativeAndroid()) {
      setStatus(s => ({ ...s, running: false, state: 'error', profileName: selected.name, server: `${selected.server}:${selected.port}`, message: 'Engine OpenVPN native hanya tersedia di Android.' }));
      showAlert('Profil berhasil disimpan, tetapi engine tunnel OpenVPN belum tersedia pada desktop/browser. Tidak ada koneksi palsu yang dibuat.', { title: 'Engine VPN Tidak Tersedia' });
      pushLog(`Connect ditolak: engine native tidak tersedia (${selected.name})`);
      return;
    }
    bridge.vpnConnect({ name: selected.name, server: selected.server, port: selected.port, proto: selected.proto, username: selected.username, password: selected.password, config: selected.config });
    setStatus(s => ({ ...s, running: true, state: 'connecting', profileName: selected.name, server: `${selected.server}:${selected.port}`, message: 'Menghubungkan...' }));
    pushLog(`Connect diminta: ${selected.name} (${selected.server}:${selected.port}/${selected.proto})`);
  };

  const disconnect = () => {
    bridge.vpnDisconnect();
    setStatus(s => ({ ...s, running: false, state: 'disconnected', message: 'Diputuskan.' }));
    pushLog('Disconnect diminta.');
  };

  const exportProfiles = () => {
    const blob = new Blob([JSON.stringify(profiles, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'mandala-vpn-profiles.json'; a.click();
    URL.revokeObjectURL(url);
    pushLog('Profil VPN diekspor.');
  };

  const importProfilesJson = async () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.onchange = async () => {
      const f = input.files?.[0]; if (!f) return;
      try {
        const arr = JSON.parse(await f.text());
        if (!Array.isArray(arr)) throw new Error('Format JSON tidak valid');
        const cleaned: VpnProfile[] = arr.filter(Boolean).map((x: any) => ({
          id: String(x.id || uid()),
          name: String(x.name || x.server || 'VPN'),
          server: String(x.server || ''),
          port: Number(x.port || 1194),
          proto: (x.proto === 'tcp' ? 'tcp' : 'udp') as 'udp' | 'tcp',
          username: x.username ? String(x.username) : undefined,
          password: x.password ? String(x.password) : undefined,
          config: x.config ? String(x.config) : undefined,
          createdAt: Number(x.createdAt || Date.now()),
        })).filter(x => x.server);
        setProfiles(prev => [...cleaned, ...prev].slice(0, 100));
        pushLog(`Import profil JSON: ${cleaned.length} profil.`);
      } catch (e: any) {
        showAlert(`Gagal import profil: ${e?.message || e}`, { title: 'Import Gagal' });
      }
    };
    input.click();
  };

  const connected = status.state === 'connected' || status.running;

  return (
    <div className="fade-in" style={{ display: 'grid', gap: 16 }}>
      <PageHeader
        icon={<ShieldCheck size={20} />}
        title="VPN Manager"
        subtitle="Kelola profil VPN (import .ovpn / manual), simpan profil, dan kontrol koneksi VPN Android secara cepat dan rapi."
        right={<Chip tone={connected ? 'var(--good)' : status.state === 'connecting' ? 'var(--warn)' : 'var(--muted)'}>{status.state.toUpperCase()}</Chip>}
      />

      <div className={connected ? 'signal-hero-card' : 'card'} style={{ padding: 20 }}>
        <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap: 12, flexWrap:'wrap' }}>
          <div>
            <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700 }}>Status Koneksi</div>
            <div style={{ fontSize: 22, fontWeight: 900, color: connected ? 'var(--good)' : 'var(--text)', marginTop: 4 }}>
              {connected ? 'VPN Terhubung' : status.state === 'connecting' ? 'Menghubungkan...' : 'VPN Tidak Aktif'}
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 6 }}>
              {status.profileName || selected?.name || 'Belum ada profil dipilih'} {status.server ? `• ${status.server}` : selected ? `• ${selected.server}:${selected.port}/${selected.proto}` : ''}
            </div>
          </div>
          <div style={{ display:'flex', gap: 8, flexWrap:'wrap' }}>
            {!connected ? (
              <button className="btn-primary" onClick={connect} style={{ display:'inline-flex', alignItems:'center', gap: 8, minWidth: 140, justifyContent:'center' }}><Play size={16} /> Connect</button>
            ) : (
              <button className="btn-danger" onClick={disconnect} style={{ display:'inline-flex', alignItems:'center', gap: 8, padding:'10px 16px', minWidth: 140, justifyContent:'center' }}><Square size={16} /> Disconnect</button>
            )}
          </div>
        </div>

        <div className="vpn-status-grid" style={{ display:'grid', gridTemplateColumns:'repeat(4, minmax(0,1fr))', gap: 10, marginTop: 16 }}>
          <Metric label="Durasi" value={fmtDur(status.durationSec || 0)} sub="Sesi aktif" />
          <Metric label="Download" value={fmtBytes(status.rxBytes || 0)} sub="RX" tone="var(--good)" />
          <Metric label="Upload" value={fmtBytes(status.txBytes || 0)} sub="TX" tone="var(--warn)" />
          <Metric label="Profil" value={profiles.length} sub="Tersimpan" />
        </div>
        {status.message && <div style={{ marginTop: 12, fontSize: 12, color: 'var(--muted)' }}>{status.message}</div>}
        {connected && <div style={{ marginTop: 8, fontSize: 11.5, color: 'var(--good)' }}>Ikon VPN aktif muncul di status bar Android selama sesi terhubung.</div>}
      </div>

      <SectionCard title="Profil VPN" icon={<Globe size={16} color="var(--accent)" />} right={
        <div style={{ display:'flex', gap: 8, flexWrap:'wrap' }}>
          <button className="btn-ghost" onClick={() => fileRef.current?.click()} style={{ padding:'7px 10px', display:'inline-flex', alignItems:'center', gap: 6 }}><FileUp size={14}/> Import .ovpn</button>
          <button className="btn-ghost" onClick={exportProfiles} style={{ padding:'7px 10px', display:'inline-flex', alignItems:'center', gap: 6 }}><Download size={14}/> Export</button>
          <button className="btn-ghost" onClick={importProfilesJson} style={{ padding:'7px 10px', display:'inline-flex', alignItems:'center', gap: 6 }}><Upload size={14}/> Import JSON</button>
          {profiles.length > 0 && <button className="btn-ghost" onClick={async () => { const ok = await showConfirm('Hapus semua profil VPN?', { title:'Hapus Semua Profil', confirmText:'Hapus', cancelText:'Batal', tone:'danger' }); if (!ok) return; setProfiles([]); setSelectedId(''); pushLog('Semua profil VPN dihapus.'); }} style={{ padding:'7px 10px', display:'inline-flex', alignItems:'center', gap: 6, color:'var(--bad)' }}><Trash2 size={14}/> Hapus Semua</button>}
          <input ref={fileRef} type="file" accept=".ovpn,.conf,.txt" style={{ display:'none' }} onChange={(e) => { const f = e.target.files?.[0]; if (f) importFile(f).catch(err => showAlert(String(err), { title:'Import Gagal' })); e.currentTarget.value=''; }} />
        </div>
      }>
        <div style={{ display:'grid', gap: 10 }}>
          <div style={{ display:'flex', gap: 10, flexWrap:'wrap' }}>
            <div style={{ flex:'1 1 260px' }}>
              <CustomSelect
                value={selected?.id || ''}
                onChange={(v) => setSelectedId(v)}
                placeholder={profiles.length ? 'Pilih profil VPN...' : 'Belum ada profil'}
                options={profiles.map(p => ({ value: p.id, label: `${p.name} — ${p.server}:${p.port}/${p.proto}` }))}
              />
            </div>
            {selected && <button className="btn-ghost" onClick={() => removeProfile(selected.id)} style={{ padding:'8px 10px', color:'var(--bad)', display:'inline-flex', alignItems:'center', gap: 6 }}><Trash2 size={14}/> Hapus</button>}
          </div>

          {selected ? (
            <div className="card-soft" style={{ padding: 12, display:'grid', gap: 8 }}>
              <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap: 8, flexWrap:'wrap' }}>
                <div style={{ fontWeight: 800, color: 'var(--text)' }}>{selected.name}</div>
                <button className="btn-ghost" style={{ padding:'6px 10px', fontSize:11 }} onClick={() => {
                  const copy: VpnProfile = { ...selected, id: uid(), name: selected.name + ' (Copy)', createdAt: Date.now() };
                  setProfiles(prev => [copy, ...prev]);
                  setSelectedId(copy.id);
                  pushLog(`Profil diduplikasi: ${copy.name}`);
                }}>Duplikat</button>
              </div>
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>Server: <span style={{ color:'var(--text)', fontFamily:'ui-monospace,monospace' }}>{selected.server}:{selected.port}</span> • Proto: <b style={{ color:'var(--text)' }}>{selected.proto.toUpperCase()}</b></div>
              {selected.username && <div style={{ fontSize: 12, color: 'var(--muted)' }}>Username: <span style={{ color:'var(--text)' }}>{selected.username}</span></div>}
              {selected.cipher && <div style={{ fontSize: 12, color: 'var(--muted)' }}>Cipher: <span style={{ color:'var(--text)' }}>{selected.cipher}</span>{selected.dev ? <span> • Dev: <span style={{ color:'var(--text)' }}>{selected.dev}</span></span> : null}</div>}
              {selected.remotes && selected.remotes.length > 1 && <div style={{ fontSize: 12, color: 'var(--muted)' }}>Remotes: <span style={{ color:'var(--text)' }}>{selected.remotes.join(', ')}</span></div>}
              {selected.hasAuth && <div style={{ fontSize: 11, color: 'var(--warn)' }}>Config membutuhkan auth-user-pass.</div>}
              {selected.config && <div style={{ fontSize: 11, color: 'var(--muted2)' }}>Config .ovpn tersimpan ({selected.config.length} chars)</div>}
              <div style={{ display:'flex', gap: 8, flexWrap:'wrap', marginTop: 4 }}>
                <button className="btn-ghost" style={{ padding:'6px 10px', fontSize:11 }} onClick={async () => { try { await navigator.clipboard.writeText(`${selected.server}:${selected.port}/${selected.proto}`); pushLog('Info server disalin.'); } catch {} }}>Copy Server</button>
                {selected.config && <button className="btn-ghost" style={{ padding:'6px 10px', fontSize:11 }} onClick={async () => { try { await navigator.clipboard.writeText(selected.config || ''); pushLog('Config disalin.'); } catch {} }}>Copy Config</button>}
              </div>
            </div>
          ) : <EmptyState text="Belum ada profil VPN. Import file .ovpn atau tambah profil manual." icon={<ShieldCheck size={18} />} />}
        </div>
      </SectionCard>

      <SectionCard title="Import / Paste Config .ovpn" icon={<FileUp size={16} color="var(--accent)" />}>
        <div style={{ display:'grid', gap: 10 }}>
          <div style={{ display:'flex', gap: 8, flexWrap:'wrap' }}>
            <button className="btn-ghost" onClick={() => fileRef.current?.click()} style={{ padding:'8px 10px', display:'inline-flex', alignItems:'center', gap: 6 }}><FileUp size={14}/> Pilih File .ovpn</button>
            <button className="btn-ghost" onClick={async () => { if (!configText.trim()) { showAlert('Tempel isi config .ovpn dulu di kolom bawah.', { title:'Config Kosong' }); return; } const p = await parseOvpn(name.trim() || 'Imported VPN', configText); setProfiles(prev => [p, ...prev]); setSelectedId(p.id); pushLog(`Config .ovpn diimpor dari teks: ${p.name}`); notify('Config VPN Diimpor', `${p.name} (${p.server}:${p.port}/${p.proto})`).catch(() => {}); }} style={{ padding:'8px 10px', display:'inline-flex', alignItems:'center', gap: 6 }}><Upload size={14}/> Import dari Teks</button>
          </div>
          <textarea className="input" value={configText} onChange={(e)=>setConfigText(e.target.value)} placeholder="Tempel isi file .ovpn di sini..." style={{ minHeight: 140, fontFamily:'ui-monospace,monospace', fontSize:12 }} />
          <div style={{ fontSize: 11.5, color: 'var(--muted)', lineHeight: 1.7 }}>Mendukung import file <b style={{ color:'var(--text)' }}>.ovpn/.conf</b> atau paste config. Parser membaca <code>remote</code>/<code>proto</code>/<code>port</code> otomatis (Rust parser saat runtime Tauri).</div>
        </div>
      </SectionCard>

      <SectionCard title="Tambah Profil Manual" icon={<Plus size={16} color="var(--accent)" />}>
        <div style={{ display:'grid', gap: 10 }}>
          <div style={{ display:'grid', gridTemplateColumns:'repeat(2, minmax(0,1fr))', gap: 10 }}>
            <label style={{ display:'grid', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color:'var(--muted)' }}>Nama Profil</span>
              <input className="input" value={name} onChange={(e)=>setName(e.target.value)} placeholder="Contoh: Server Kantor" />
            </label>
            <label style={{ display:'grid', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color:'var(--muted)' }}>Server / Host</span>
              <input className="input" value={server} onChange={(e)=>setServer(e.target.value)} placeholder="vpn.example.com" />
            </label>
          </div>
          <div style={{ display:'grid', gridTemplateColumns:'repeat(3, minmax(0,1fr))', gap: 10 }}>
            <label style={{ display:'grid', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color:'var(--muted)' }}>Port</span>
              <input className="input" type="number" min={1} max={65535} value={port} onChange={(e)=>setPort(Number(e.target.value || 1194))} />
            </label>
            <label style={{ display:'grid', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color:'var(--muted)' }}>Protokol</span>
              <CustomSelect value={proto} onChange={(v)=>setProto(v as 'udp'|'tcp')} options={[{value:'udp',label:'UDP'},{value:'tcp',label:'TCP'}]} />
            </label>
            <label style={{ display:'grid', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color:'var(--muted)' }}>Username (opsional)</span>
              <input className="input" value={username} onChange={(e)=>setUsername(e.target.value)} placeholder="username" />
            </label>
          </div>
          <div style={{ display:'grid', gridTemplateColumns:'repeat(2, minmax(0,1fr))', gap: 10 }}>
            <label style={{ display:'grid', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color:'var(--muted)' }}>Password (opsional)</span>
              <input className="input" type="password" value={password} onChange={(e)=>setPassword(e.target.value)} placeholder="password" />
            </label>
            <label style={{ display:'grid', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color:'var(--muted)' }}>Catatan / Config (opsional)</span>
              <input className="input" value={configText} onChange={(e)=>setConfigText(e.target.value)} placeholder="Paste config ringkas (opsional)" />
            </label>
          </div>
          <div>
            <button className="btn-primary" onClick={addManual} style={{ display:'inline-flex', alignItems:'center', gap: 8 }}><Plus size={16}/> Simpan Profil</button>
          </div>
        </div>
      </SectionCard>

      <SectionCard title="Log VPN" icon={<KeyRound size={16} color="var(--accent)" />} right={<button className="btn-ghost" onClick={() => setLogs(['Log dibersihkan.'])} style={{ padding:'7px 10px', fontSize:12 }}>Bersihkan</button>}>
        <div style={{ display:'grid', gap: 6, maxHeight: 220, overflow:'auto' }}>
          {logs.map((l, i) => <div key={i} style={{ fontSize: 11.5, color: 'var(--muted)', fontFamily:'ui-monospace,monospace', padding:'6px 0', borderBottom:'1px solid var(--border-subtle)' }}>{l}</div>)}
        </div>
        <InfoNote>
          <b>Cara cepat:</b> 1) Import file <b>.ovpn</b> / tambah profil manual, 2) pilih profil, 3) tekan <b>Connect</b>. Android akan menampilkan izin VPN (pertama kali) dan ikon VPN di status bar saat sesi aktif. Untuk tunnel OpenVPN end-to-end ke server, gunakan config server yang valid dan kompatibel.
        </InfoNote>
      </SectionCard>
    </div>
  );
}
