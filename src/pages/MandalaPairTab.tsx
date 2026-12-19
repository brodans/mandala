import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Copy, ExternalLink, Link2, QrCode, RefreshCw, Send, Server, Smartphone, Wifi, AlertCircle, CheckCircle2, FileUp, X, FolderOpen, ShieldCheck } from 'lucide-react';
import { PageHeader, SectionCard, Metric, InfoNote, Chip } from '../components/ui';
import { showToast } from '../lib/toast';
import { makeQrSvg } from '../lib/qr';
import { invoke } from '@tauri-apps/api/core';

type ServerInfo = {
  name: string;
  version: string;
  host: string;
  port: number;
  urls: string[];
  primaryUrl: string;
  wsUrl?: string;
  ws_url?: string;
  https_required?: boolean;
  token?: string;
};

type TransferItem = {
  id: string;
  name: string;
  size: number;
  checksum?: string;
  mime?: string;
  createdAt?: number;
  encrypted?: boolean;
  stored?: boolean;
  status?: string;
};

const STORAGE_KEY = 'mandala.mandala-pair.serverUrl';

function defaultServerUrl(): string {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) return saved;
  const proto = window.location.protocol === 'https:' ? 'https:' : 'http:';
  const host = window.location.hostname || 'localhost';
  // When Mandala dev server runs on 5173 etc, Mandala Pair server defaults to 3000
  return `${proto}//${host}:3000`;
}

function normalizeUrl(input: string): string {
  let v = input.trim();
  if (!v) return v;
  if (!/^https?:\/\//i.test(v)) v = 'http://' + v;
  return v.replace(/\/$/, '');
}

export default function MandalaPairTab() {
  const [serverUrl, setServerUrl] = useState<string>(defaultServerUrl);
  const [inputUrl, setInputUrl] = useState<string>(defaultServerUrl);
  const [status, setStatus] = useState<'idle' | 'checking' | 'online' | 'offline'>('idle');
  const [info, setInfo] = useState<ServerInfo | null>(null);
  const [selectedUrl, setSelectedUrl] = useState<string>('');
  const [lastChecked, setLastChecked] = useState<number | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [nativeRunning, setNativeRunning] = useState(false);
  const [nativeClients, setNativeClients] = useState(0);
  const [nativePort, setNativePort] = useState(0);
  const [pairToken, setPairToken] = useState('');
  const [inbox, setInbox] = useState<TransferItem[]>([]);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const uploadAbortRef = useRef<AbortController | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const effectiveShareUrl = selectedUrl || info?.primaryUrl || serverUrl;

  const qrSvg = useMemo(() => {
    try {
      return makeQrSvg(effectiveShareUrl, { size: 240, margin: 4, fg: '#0f172a', bg: '#ffffff' });
    } catch {
      return '';
    }
  }, [effectiveShareUrl]);

  const qrDataUrl = useMemo(() => {
    if (!qrSvg) return '';
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(qrSvg)}`;
  }, [qrSvg]);

  const checkServer = useCallback(async (url?: string) => {
    const target = normalizeUrl(url ?? serverUrl);
    if (!target) return;
    setStatus('checking');
    try {
      const ctrl = new AbortController();
      const t = window.setTimeout(() => ctrl.abort(), 3500);
      try {
        const res = await fetch(`${target}/info`, { signal: ctrl.signal, cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const raw = (await res.json()) as ServerInfo & { primary_url?: string; ws_url?: string; token?: string };
        const data: ServerInfo = { ...raw, primaryUrl: raw.primaryUrl || raw.primary_url || target, urls: raw.urls || [target], wsUrl: raw.wsUrl || raw.ws_url, token: raw.token || '' };
        setInfo(data);
        if (data.token) setPairToken(data.token);
        setStatus('online');
        setLastChecked(Date.now());
        // pick best URL: prefer selected if still valid, else primary, else first LAN
        setSelectedUrl((prev) => {
          if (prev && (prev === data.primaryUrl || data.urls.includes(prev) || prev === target)) return prev;
          return data.primaryUrl || data.urls[0] || target;
        });
      } finally {
        window.clearTimeout(t);
      }
    } catch {
      setStatus('offline');
      setInfo(null);
      setLastChecked(Date.now());
    }
  }, [serverUrl]);

  useEffect(() => {
    checkServer(serverUrl);
    const refreshNativeStatus = () => invoke<{ running: boolean; clients?: number; port?: number }>('mandala_pair_status')
      .then((result) => { setNativeRunning(!!result.running); setNativeClients(result.clients || 0); setNativePort(result.port || 0); })
      .catch(() => { setNativeRunning(false); setNativeClients(0); setNativePort(0); });
    refreshNativeStatus();
    const nativeTimer = window.setInterval(refreshNativeStatus, 10000);
    return () => { window.clearInterval(nativeTimer); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const startNativePair = async () => {
    try {
      const result = await invoke<ServerInfo>('mandala_pair_start', { port: 0 });
      setNativeRunning(true);
      const nativeResult = result as ServerInfo & { primary_url?: string; token?: string };
      if (nativeResult?.token) setPairToken(nativeResult.token);
      if (nativeResult?.primary_url || nativeResult?.primaryUrl) {
        const url = nativeResult.primary_url || nativeResult.primaryUrl;
        setServerUrl(url); setInputUrl(url); setSelectedUrl(url); checkServer(url);
      }
      showToast('Mandala Pair native aktif.', 'success');
    } catch (error) {
      showToast(String(error || 'Gagal mengaktifkan Mandala Pair native.'), 'error');
    }
  };

  const stopNativePair = async () => {
    try { await invoke('mandala_pair_stop'); setNativeRunning(false); showToast('Mandala Pair native dihentikan.', 'success'); }
    catch (error) { showToast(String(error || 'Gagal menghentikan Mandala Pair.'), 'error'); }
  };

  useEffect(() => {
    if (!autoRefresh) return;
    const id = window.setInterval(() => { checkServer(serverUrl); }, 8000);
    return () => window.clearInterval(id);
  }, [autoRefresh, checkServer, serverUrl]);

  const applyUrl = () => {
    const normalized = normalizeUrl(inputUrl);
    if (!normalized) { showToast('URL server tidak valid.', 'error'); return; }
    setServerUrl(normalized);
    setInputUrl(normalized);
    localStorage.setItem(STORAGE_KEY, normalized);
    checkServer(normalized);
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(effectiveShareUrl);
      showToast('Link Mandala Pair disalin.', 'success');
    } catch {
      showToast('Gagal menyalin link.', 'error');
    }
  };

  const openLink = () => {
    window.open(effectiveShareUrl, '_blank', 'noopener,noreferrer');
  };

  const statusTone = status === 'online' ? 'var(--good)' : status === 'offline' ? 'var(--bad)' : 'var(--warn)';
  const statusLabel = status === 'online' ? 'Online' : status === 'offline' ? 'Offline' : status === 'checking' ? 'Mengecek...' : 'Belum dicek';
  const addFiles = (incoming: FileList | File[]) => {
    const next = Array.from(incoming).filter((file) => file.size > 0);
    setFiles((current) => [...current, ...next].slice(0, 50));
  };
  const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
  const loadInbox = useCallback(async () => {
    if (!effectiveShareUrl) return;
    try {
      const r = await fetch(`${effectiveShareUrl}/transfers?token=${encodeURIComponent(pairToken)}`, { cache: 'no-store' });
      const j = await r.json() as { ok?: boolean; items?: TransferItem[] };
      if (j.ok && Array.isArray(j.items)) setInbox(j.items);
    } catch { /* ignore */ }
  }, [effectiveShareUrl, pairToken]);

  useEffect(() => { if (status === 'online' && pairToken) void loadInbox(); }, [status, pairToken, loadInbox]);

  const sha256Hex = async (buf: ArrayBuffer) => {
    const hash = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, '0')).join('');
  };

  const sendFiles = async () => {
    if (!files.length) return;
    if (status !== 'online') { showToast('Hubungkan ke server Pair terlebih dahulu.', 'error'); return; }
    if (!pairToken) { showToast('Token pair belum tersedia. Cek server terlebih dahulu.', 'error'); return; }
    setSending(true); setUploadPct(0);
    const controller = new AbortController();
    uploadAbortRef.current = controller;
    try {
      for (const file of files) {
        const raw = await file.arrayBuffer();
        const checksum = await sha256Hex(raw);
        const createRes = await fetch(`${effectiveShareUrl}/upload/session?token=${encodeURIComponent(pairToken)}`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: file.name, size: raw.byteLength, checksum, mime: file.type || 'application/octet-stream', encrypted: false }),
          signal: controller.signal,
        });
        const createJson = await createRes.json() as any;
        if (!createJson.ok) throw new Error(createJson.error || 'Gagal membuat sesi upload');
        const uploadId = createJson.session.uploadId as string;
        let offset = 0;
        const chunkSize = 512 * 1024;
        while (offset < raw.byteLength) {
          const end = Math.min(raw.byteLength, offset + chunkSize);
          const chunk = raw.slice(offset, end);
          let ok = false; let lastErr = '';
          for (let attempt = 0; attempt < 3 && !ok; attempt++) {
            try {
              const r = await fetch(`${effectiveShareUrl}/upload/session/${encodeURIComponent(uploadId)}?token=${encodeURIComponent(pairToken)}&offset=${offset}`, { method: 'PUT', body: chunk, signal: controller.signal });
              const j = await r.json() as any;
              if (!j.ok) throw new Error(j.error || `HTTP ${r.status}`);
              offset = Number(j.received || end);
              ok = true;
              setUploadPct(Math.floor((offset / raw.byteLength) * 100));
            } catch (e: any) { lastErr = e?.message || String(e); if (controller.signal.aborted) throw e; await new Promise((res) => setTimeout(res, 400 * (attempt + 1))); }
          }
          if (!ok) throw new Error(`Resume gagal: ${lastErr}`);
        }
        const fin = await fetch(`${effectiveShareUrl}/upload/session/${encodeURIComponent(uploadId)}/finish?token=${encodeURIComponent(pairToken)}`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ checksum, from: 'mandala-app' }), signal: controller.signal,
        });
        const finJson = await fin.json() as any;
        if (!finJson.ok) throw new Error(finJson.error || 'Gagal finalize upload');
      }
      showToast(`${files.length} file berhasil dikirim ke inbox.`, 'success');
      setFiles([]);
      await loadInbox();
    } catch (error) {
      if ((error as any)?.name === 'AbortError') showToast('Upload dibatalkan.', 'warn');
      else showToast(`Gagal mengirim file: ${error instanceof Error ? error.message : String(error)}`, 'error');
    } finally { uploadAbortRef.current = null; setSending(false); setUploadPct(null); }
  };
  const cancelUpload = () => { uploadAbortRef.current?.abort(); };
  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  };

  return (
    <div className="fade-in" style={{ display: 'grid', gap: 16 }}>
      <PageHeader
        icon={<Send size={20} />}
        title="Mandala Pair - Kirim File"
        subtitle="Kirim file, foto, video, dan teks antar perangkat secara langsung lewat jaringan lokal. Scan QR atau buka link di perangkat lain."
        right={<Chip tone={statusTone}>{statusLabel}</Chip>}
      />

      <SectionCard
        title="Koneksi Server Mandala Pair"
        icon={<Server size={16} color="var(--accent)" />}
        right={
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--muted)' }}>
              <input type="checkbox" checked={autoRefresh} onChange={(e) => setAutoRefresh(e.target.checked)} />
              Auto refresh
            </label>
            <button className="btn-ghost" onClick={() => checkServer(serverUrl)} style={{ padding: '7px 10px', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <RefreshCw size={14} /> Cek
            </button>
          </div>
        }
      >
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <input
            className="input"
            value={inputUrl}
            onChange={(e) => setInputUrl(e.target.value)}
            placeholder="http://192.168.1.10:3000"
            style={{ flex: '1 1 260px' }}
            onKeyDown={(e) => { if (e.key === 'Enter') applyUrl(); }}
          />
          <button className="btn-primary" onClick={applyUrl} disabled={!inputUrl.trim()}>Simpan & Hubungkan</button>
          {nativeRunning ? <button className="btn-ghost" onClick={stopNativePair}>Hentikan Native</button> : <button className="btn-ghost" onClick={startNativePair}>Aktifkan Native Rust</button>}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 180px), 1fr))', gap: 10, marginTop: 14 }}>
          <Metric label="Status" value={statusLabel} sub={lastChecked ? `Dicek ${new Date(lastChecked).toLocaleTimeString()}` : 'Belum dicek'} tone={statusTone} />
          <Metric label="Native Rust" value={nativeRunning ? 'Aktif' : 'Tidak aktif'} sub={nativeRunning ? `${nativeClients} perangkat • port ${nativePort || '-'}` : 'Server native belum aktif'} tone={nativeRunning ? 'var(--good)' : 'var(--muted)'} />
          <Metric label="Server URL" value={<span style={{ fontSize: 13, wordBreak: 'break-all' }}>{serverUrl}</span>} sub={pairToken ? `Token: ${pairToken}` : (info?.name || 'Mandala Pair')} />
        </div>

        {status === 'offline' && (
          <div className="card-soft" style={{ marginTop: 14, padding: 14, display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            <AlertCircle size={18} color="var(--warn)" style={{ flex: '0 0 auto', marginTop: 2 }} />
            <div style={{ fontSize: 13, color: 'var(--muted)', lineHeight: 1.6 }}>
              <div style={{ fontWeight: 700, color: 'var(--text)', marginBottom: 6 }}>Server Mandala Pair belum aktif</div>
              <div>Jalankan server Mandala Pair di perangkat ini (atau perangkat host) lalu tekan <b>Cek</b>.</div>
              <div style={{ marginTop: 8, fontFamily: 'var(--mono, monospace)', fontSize: 12, padding: '8px 10px', background: 'var(--bg)', borderRadius: 8, wordBreak: 'break-all' }}>
                npm run mandala-pair
              </div>
              <div style={{ marginTop: 6, fontSize: 12, color: 'var(--muted2)' }}>
                Atau: <span style={{ fontFamily: 'var(--mono, monospace)' }}>npx tsx mandala-pair-server/index.ts</span>
              </div>
            </div>
          </div>
        )}

        {status === 'online' && (
          <div className="card-soft" style={{ marginTop: 14, padding: 12, display: 'flex', gap: 10, alignItems: 'center' }}>
            <CheckCircle2 size={18} color="var(--good)" />
            <div style={{ fontSize: 13, color: 'var(--muted)' }}>
              Server aktif. Perangkat lain di jaringan yang sama bisa scan QR atau buka link di bawah untuk kirim file.
            </div>
          </div>
        )}
      </SectionCard>

      <SectionCard title="Kirim File dengan Cepat" icon={<FileUp size={16} color="var(--accent)" />}>
        <div
          onDragOver={(event) => { event.preventDefault(); setDragActive(true); }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(event) => { event.preventDefault(); setDragActive(false); addFiles(event.dataTransfer.files); }}
          onClick={() => fileInputRef.current?.click()}
          className="card-soft"
          style={{ padding: 22, textAlign: 'center', border: `1px dashed ${dragActive ? 'var(--accent)' : 'var(--border)'}`, background: dragActive ? 'color-mix(in srgb, var(--accent) 10%, transparent)' : undefined, cursor: 'pointer' }}
        >
          <input ref={fileInputRef} type="file" multiple hidden onChange={(event) => { if (event.target.files) addFiles(event.target.files); event.target.value = ''; }} />
          <FolderOpen size={30} color="var(--accent)" style={{ marginBottom: 8 }} />
          <div style={{ fontWeight: 700 }}>Tarik file ke sini atau pilih file</div>
          <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 5 }}>Maksimal 50 file • file tetap berada di perangkat ini sampai dikirim</div>
        </div>
        {files.length > 0 && <div style={{ display: 'grid', gap: 8, marginTop: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, color: 'var(--muted)' }}>
            <span>{files.length} file • {formatBytes(totalBytes)}</span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn-primary" disabled={sending || status !== 'online'} onClick={sendFiles} style={{ padding: '7px 10px' }}>{sending ? `Mengirim...${uploadPct != null ? ` ${uploadPct}%` : ''}` : 'Kirim file'}</button>
              {sending && <button className="btn-ghost" onClick={cancelUpload} style={{ padding: '7px 10px' }}>Batalkan</button>}
              <button className="btn-ghost" onClick={() => setFiles([])} style={{ padding: '5px 8px', display: 'inline-flex', gap: 5, alignItems: 'center' }}><X size={13} /> Bersihkan</button>
            </div>
          </div>
          {files.slice(0, 8).map((file, index) => <div key={`${file.name}-${file.lastModified}-${index}`} className="card-soft" style={{ padding: '9px 11px', display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12 }}><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{file.name}</span><span style={{ color: 'var(--muted2)', flex: '0 0 auto' }}>{formatBytes(file.size)}</span></div>)}
          {files.length > 8 && <div style={{ fontSize: 12, color: 'var(--muted2)', textAlign: 'center' }}>+{files.length - 8} file lainnya</div>}
        </div>}
        <InfoNote><span style={{ display: 'inline-flex', gap: 8, alignItems: 'flex-start' }}><ShieldCheck size={14} style={{ marginTop: 2, flex: '0 0 auto' }} /><span>Transfer file belum dimulai. Daftar ini hanya menyiapkan file lokal; hubungkan perangkat tujuan dan gunakan server Pair yang tersedia. Koneksi saat ini tidak terenkripsi end-to-end.</span></span></InfoNote>
      </SectionCard>

      <SectionCard title="Cara Pakai" icon={<Smartphone size={16} color="var(--accent)" />}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 180px), 1fr))', gap: 10 }}>
          {[
            { n: '1', t: 'Aktifkan server', d: 'Jalankan Mandala Pair native/server lalu pastikan status Online.' },
            { n: '2', t: 'Hubungkan perangkat', d: 'Scan QR atau buka link pada perangkat lain di Wi-Fi/hotspot yang sama.' },
            { n: '3', t: 'Kirim file', d: 'Pilih file di web UI Mandala Pair dan kirim langsung antar perangkat.' },
          ].map((s) => (
            <div key={s.n} className="card-soft" style={{ padding: 12, display: 'grid', gap: 4 }}>
              <div style={{ fontSize: 11, color: 'var(--accent)', fontWeight: 800 }}>Langkah {s.n}</div>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>{s.t}</div>
              <div style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.55 }}>{s.d}</div>
            </div>
          ))}
        </div>
      </SectionCard>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: 16 }}>
        <SectionCard title="Scan QR untuk Terhubung" icon={<QrCode size={16} color="var(--accent)" />}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
            <div style={{ background: '#fff', padding: 14, borderRadius: 16, boxShadow: '0 4px 24px rgba(0,0,0,0.08)' }}>
              {qrDataUrl ? (
                <img src={qrDataUrl} alt="QR Mandala Pair" width={240} height={240} style={{ display: 'block', width: 240, maxWidth: '100%', height: 'auto' }} />
              ) : (
                <div style={{ width: 240, height: 240, display: 'grid', placeItems: 'center', color: '#666', fontSize: 13 }}>QR tidak tersedia</div>
              )}
            </div>
            <div style={{ textAlign: 'center', width: '100%' }}>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 6 }}>Link berbagi (buka di browser perangkat lain)</div>
              <div style={{ fontSize: 13.5, fontWeight: 700, wordBreak: 'break-all', lineHeight: 1.5 }}>{effectiveShareUrl}</div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
              <button className="btn-primary" onClick={copyLink} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Copy size={14} /> Salin Link</button>
              <button className="btn-ghost" onClick={openLink} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><ExternalLink size={14} /> Buka</button>
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Pilih Alamat Jaringan" icon={<Wifi size={16} color="var(--accent)" />}>
          <div style={{ display: 'grid', gap: 10 }}>
            <div style={{ fontSize: 13, color: 'var(--muted)', lineHeight: 1.6 }}>
              Pilih alamat yang bisa diakses perangkat lain. Biasanya alamat <b>192.168.x.x</b> (Wi-Fi/hotspot yang sama).
            </div>

            {(info?.urls?.length ? info.urls : [serverUrl]).map((url) => {
              const active = url === effectiveShareUrl;
              return (
                <button
                  key={url}
                  onClick={() => setSelectedUrl(url)}
                  className="card-soft"
                  style={{
                    padding: 12,
                    textAlign: 'left',
                    border: active ? '1px solid var(--accent)' : '1px solid transparent',
                    background: active ? 'color-mix(in srgb, var(--accent) 10%, transparent)' : undefined,
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Link2 size={15} color={active ? 'var(--accent)' : 'var(--muted)'} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, wordBreak: 'break-all' }}>{url}</div>
                      <div style={{ fontSize: 11, color: 'var(--muted2)', marginTop: 3 }}>
                        {url.includes('localhost') || url.includes('127.0.0.1') ? 'Hanya perangkat ini (localhost)' : 'Bisa diakses perangkat lain di jaringan yang sama'}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}

            <InfoNote>
              <span style={{ display: 'inline-flex', gap: 8, alignItems: 'flex-start' }}>
                <Smartphone size={14} style={{ marginTop: 2, flex: '0 0 auto' }} />
                <span>Pastikan perangkat lain terhubung ke jaringan Wi-Fi/hotspot yang sama. Lalu scan QR atau ketik alamat di atas di browser.</span>
              </span>
            </InfoNote>
          </div>
        </SectionCard>
      </div>

      <SectionCard title="Token Pair & Inbox Transfer" icon={<ShieldCheck size={16} color="var(--accent)" />} right={<button className="btn-ghost" onClick={() => void loadInbox()} style={{ padding: '7px 10px' }}>Refresh Inbox</button>}>
        <div style={{ display: 'grid', gap: 12 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <Metric label="Token Pair" value={<span style={{ fontFamily: 'var(--mono, monospace)' }}>{pairToken || '-'}</span>} sub="Dibutuhkan untuk upload/download/inbox" />
            <Metric label="File Inbox" value={String(inbox.length)} sub={uploadPct != null ? `Upload ${uploadPct}%` : 'Riwayat transfer tersimpan'} />
          </div>
          {pairToken && <div style={{ fontSize: 12, color: 'var(--muted)' }}>Link dengan token: <span style={{ wordBreak: 'break-all' }}>{effectiveShareUrl}/?token={pairToken}</span></div>}
          <div style={{ display: 'grid', gap: 8 }}>
            {inbox.length === 0 ? (
              <div className="card-soft" style={{ padding: 14, fontSize: 13, color: 'var(--muted)' }}>Belum ada file di inbox.</div>
            ) : inbox.map((it) => (
              <div key={it.id} className="card-soft" style={{ padding: 12, display: 'flex', gap: 10, justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, wordBreak: 'break-word' }}>{it.name}</div>
                  <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4, lineHeight: 1.5 }}>
                    {Math.round((it.size || 0) / 1024)} KB • {it.encrypted ? 'E2EE' : 'plain'} • {it.checksum ? `checksum ${it.checksum.slice(0, 12)}…` : 'tanpa checksum'} • {it.createdAt ? new Date(it.createdAt).toLocaleString() : '-'}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <a className="btn-ghost" href={`${effectiveShareUrl}/download/${encodeURIComponent(it.id)}?token=${encodeURIComponent(pairToken)}`} style={{ padding: '7px 10px', textDecoration: 'none' }}>Download</a>
                  <button className="btn-ghost" onClick={async () => { await fetch(`${effectiveShareUrl}/transfers/${encodeURIComponent(it.id)}?token=${encodeURIComponent(pairToken)}`, { method: 'DELETE' }); await loadInbox(); }} style={{ padding: '7px 10px' }}>Hapus</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </SectionCard>

    </div>
  );
}
