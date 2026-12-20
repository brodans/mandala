import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileUp, Globe, Power, Shield, ShieldCheck, Square, Trash2, Wifi } from 'lucide-react';
import { EmptyState, PageHeader, Metric, Chip, SectionCard } from '../components/ui';
import * as bridge from '../lib/bridge';
import type { VpnProfile } from '../types';
import { KEYS, store } from '../lib/storage';
import { showAlert, showConfirm } from '../lib/uiDialog';
import { notify } from '../lib/notifications';
import { showToast } from '../lib/toast';

const MAX_PROFILE_BYTES = 1024 * 1024;

function parseProfile(fileName: string, config: string): VpnProfile {
  if (!config.trim()) throw new Error('File profil kosong.');
  if (!/^\s*(?:client|tls-client)(?:\s|$)/im.test(config)) {
    throw new Error('Profil harus menyatakan mode client atau tls-client.');
  }
  if (/^\s*dev\s+tap(?:\s|$)/im.test(config)) {
    throw new Error('Profil TAP tidak didukung. Pilih profil OpenVPN dengan dev tun.');
  }

  const remotes = config.split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#') && !line.startsWith(';'))
    .map((line) => /^remote\s+(\S+)(?:\s+(\d+))?(?:\s+(\S+))?/i.exec(line))
    .filter((match): match is RegExpExecArray => !!match);
  if (!remotes.length) throw new Error('Direktif remote tidak ditemukan. Profil belum memiliki server tujuan.');

  const globalProto = /^\s*proto\s+(\S+)/im.exec(config)?.[1];
  const endpoints = remotes.map((match) => {
    const port = match[2] ? Number(match[2]) : 1194;
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`Port server tidak valid: ${match[2] || ''}`);
    return { server: match[1], port, proto: /tcp/i.test(match[3] || globalProto || '') ? 'tcp' as const : 'udp' as const };
  });
  const first = endpoints[0];
  const name = fileName.replace(/\.(ovpn|conf)$/i, '').trim() || 'Profil OpenVPN';

  return {
    id: `vpn-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name,
    server: first.server,
    port: first.port,
    proto: first.proto,
    remotes: endpoints.map((endpoint) => `${endpoint.server}:${endpoint.port}/${endpoint.proto}`),
    hasAuth: /^\s*auth-user-pass(?:\s|$)/im.test(config),
    config,
    createdAt: Date.now(),
  };
}

function readProfiles(): VpnProfile[] {
  const value = store.get<unknown>(KEYS.vpnProfiles, []);
  if (!Array.isArray(value)) return [];
  return value.filter((profile): profile is VpnProfile =>
    !!profile && typeof profile === 'object' && typeof profile.id === 'string' &&
    typeof profile.name === 'string' && typeof profile.server === 'string' && typeof profile.config === 'string'
  );
}

function fmtBytes(n: number) {
  if (!Number.isFinite(n) || n <= 0) return '0 B';
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  let v = n;
  let i = 0;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return `${v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)} ${u[i]}`;
}

function fmtDur(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}` : `${m}:${String(ss).padStart(2, '0')}`;
}

export default function VpnTab() {
  const [status, setStatus] = useState(() => bridge.vpnGetStatus());
  const [busy, setBusy] = useState(false);
  const [profiles, setProfiles] = useState<VpnProfile[]>(readProfiles);
  const [selectedProfileId, setSelectedProfileId] = useState(() => store.get(KEYS.selectedVpnProfile, ''));
  const fileInputRef = useRef<HTMLInputElement>(null);
  const selectedProfile = profiles.find((profile) => profile.id === selectedProfileId) || profiles[0] || null;

  useEffect(() => { store.set(KEYS.vpnProfiles, profiles); }, [profiles]);
  useEffect(() => {
    if (selectedProfile && selectedProfile.id !== selectedProfileId) setSelectedProfileId(selectedProfile.id);
    store.set(KEYS.selectedVpnProfile, selectedProfile?.id || '');
  }, [selectedProfile, selectedProfileId]);

  useEffect(() => {
    const id = window.setInterval(() => setStatus(bridge.vpnGetStatus()), 1200);
    return () => window.clearInterval(id);
  }, []);

  const connected = status.state === 'connected';
  const connecting = status.state === 'connecting';
  const connect = async () => {
    if (!selectedProfile) {
      await showAlert('Impor profil OpenVPN yang valid terlebih dahulu.', { title: 'Profil Belum Dipilih' });
      return;
    }
    await showAlert(`Profil “${selectedProfile.name}” lolos validasi dasar, tetapi engine OpenVPN belum terintegrasi. Tidak ada koneksi yang dimulai.`, { title: 'Engine VPN Belum Tersedia' });
  };

  const importProfile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      if (file.size > MAX_PROFILE_BYTES) throw new Error('Ukuran profil melebihi batas 1 MiB.');
      const profile = parseProfile(file.name, await file.text());
      const accepted = await showConfirm(
        'Profil OpenVPN dapat berisi sertifikat, private key, atau kredensial. Mandala akan menyimpannya di penyimpanan lokal aplikasi tanpa enkripsi. Lanjutkan?',
        { title: 'Simpan Profil Lokal', confirmText: 'Simpan', cancelText: 'Batal' },
      );
      if (!accepted) return;
      setProfiles((current) => [profile, ...current]);
      setSelectedProfileId(profile.id);
      showToast(`Profil “${profile.name}” berhasil diimpor.`, 'success');
    } catch (error) {
      void showAlert(error instanceof Error ? error.message : 'Gagal membaca profil OpenVPN.', { title: 'Impor Profil Gagal' });
    }
  };

  const removeProfile = async () => {
    if (!selectedProfile) return;
    const accepted = await showConfirm(`Hapus profil “${selectedProfile.name}” dari penyimpanan lokal?`, {
      title: 'Hapus Profil', confirmText: 'Hapus', cancelText: 'Batal', tone: 'danger',
    });
    if (!accepted) return;
    setProfiles((current) => current.filter((profile) => profile.id !== selectedProfile.id));
    setSelectedProfileId('');
  };

  const exportProfile = () => {
    if (!selectedProfile?.config) return;
    const blob = new Blob([selectedProfile.config], { type: 'application/x-openvpn-profile' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${selectedProfile.name.replace(/[^\w.-]+/g, '-')}.ovpn`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const disconnect = () => {
    if (busy) return;
    setBusy(true);
    try {
      bridge.vpnDisconnect();
      setStatus((s) => ({ ...s, running: false, state: 'disconnected', message: 'VPN diputuskan.' }));
      notify('VPN', 'VPN diputuskan.').catch(() => {});
    } finally {
      window.setTimeout(() => setBusy(false), 500);
    }
  };

  const tone = connected ? 'var(--warn)' : connecting ? 'var(--warn)' : status.state === 'error' ? 'var(--bad)' : 'var(--muted)';
  const label = connected ? 'INTERFACE LOKAL' : connecting ? 'MENYIAPKAN INTERFACE' : status.state === 'error' ? 'GAGAL' : 'ENGINE TIDAK AKTIF';

  return (
    <div className="fade-in" style={{ display: 'grid', gap: 16 }}>
      <PageHeader
        icon={<ShieldCheck size={20} />}
        title="VPN"
        right={<Chip tone={tone}>{label}</Chip>}
      />

      <SectionCard title="Profil OpenVPN" icon={<Globe size={16} color="var(--accent)" />}>
        <input ref={fileInputRef} type="file" accept=".ovpn,.conf,application/x-openvpn-profile" hidden onChange={importProfile} />
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          <button className="btn-primary" onClick={() => fileInputRef.current?.click()} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '9px 13px' }}>
            <FileUp size={16} /> Impor .ovpn / .conf
          </button>
          {selectedProfile && <button className="btn-ghost" onClick={exportProfile} style={{ padding: '9px 13px' }}>Ekspor profil</button>}
          {selectedProfile && <button className="btn-danger" onClick={removeProfile} style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '9px 13px' }}><Trash2 size={15} /> Hapus</button>}
        </div>

        {profiles.length === 0 ? (
          <EmptyState text="Belum ada profil VPN. Impor file OpenVPN untuk menyimpan dan memeriksa endpoint-nya." icon={<Shield size={18} />} />
        ) : (
          <div style={{ display: 'grid', gap: 10 }}>
            <label style={{ display: 'grid', gap: 6 }}>
              <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 750 }}>Profil tersimpan ({profiles.length})</span>
              <select className="input" value={selectedProfile?.id || ''} onChange={(event) => setSelectedProfileId(event.target.value)}>
                {profiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.name} · {profile.server}:{profile.port}/{profile.proto}</option>)}
              </select>
            </label>
            {selectedProfile && (
              <div className="card-soft" style={{ padding: 12, display: 'grid', gap: 7 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, color: 'var(--good)', fontSize: 12, fontWeight: 800 }}>
                  <CheckCircle2 size={15} /> Format dasar terbaca
                </div>
                <div style={{ fontSize: 12, color: 'var(--muted)', overflowWrap: 'anywhere' }}>
                  Endpoint: <strong style={{ color: 'var(--text)' }}>{selectedProfile.remotes?.join(', ') || `${selectedProfile.server}:${selectedProfile.port}/${selectedProfile.proto}`}</strong>
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 7, color: 'var(--warn-text)', fontSize: 11.5, lineHeight: 1.5 }}>
                  <AlertTriangle size={14} style={{ flex: '0 0 auto', marginTop: 1 }} />
                  Pemeriksaan ini hanya membaca struktur dasar. Koneksi dan kompatibilitas directive belum dapat diuji tanpa engine OpenVPN.
                </div>
              </div>
            )}
          </div>
        )}
      </SectionCard>

      <div className={connected ? 'signal-hero-card' : 'card'} style={{ padding: 24, display: 'grid', gap: 18, justifyItems: 'center', textAlign: 'center' }}>
        <div style={{
          width: 148, height: 148, borderRadius: 999, display: 'grid', placeItems: 'center',
          background: connected ? 'rgba(34,197,94,0.10)' : connecting ? 'rgba(245,158,11,0.10)' : 'rgba(148,163,184,0.08)',
          border: `2px solid ${connected ? 'rgba(34,197,94,0.35)' : connecting ? 'rgba(245,158,11,0.35)' : 'var(--border)'}`,
          boxShadow: connected ? '0 0 0 10px rgba(34,197,94,0.06)' : 'none',
          transition: 'all .2s ease',
        }}>
          <button
            onClick={connected || connecting ? disconnect : connect}
            disabled={busy}
            style={{
              width: 118, height: 118, borderRadius: 999, border: 'none', cursor: busy ? 'default' : 'pointer',
              background: connected ? 'linear-gradient(180deg, #22c55e, #16a34a)' : connecting ? 'linear-gradient(180deg, #f59e0b, #d97706)' : 'linear-gradient(180deg, #334155, #1e293b)',
              color: '#fff', display: 'grid', placeItems: 'center', gap: 6,
              boxShadow: '0 10px 24px rgba(0,0,0,0.25)',
            }}
            aria-label={connected ? 'Putuskan VPN' : 'Hubungkan VPN'}
          >
            <Power size={38} />
            <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: 0.4 }}>{connected ? 'STOP' : connecting ? '...' : 'START'}</span>
          </button>
        </div>

        <div style={{ display: 'grid', gap: 6 }}>
          <div style={{ fontSize: 24, fontWeight: 900, color: connected ? 'var(--good)' : 'var(--text)' }}>
            {connected ? 'Interface Lokal Aktif' : connecting ? 'Menyiapkan Interface Lokal...' : 'Tunnel VPN Tidak Tersedia'}
          </div>
          <div style={{ fontSize: 13, color: 'var(--muted)' }}>
            {status.profileName || selectedProfile?.name || 'Tidak ada profil VPN aktif'}{status.server ? ` • ${status.server}` : selectedProfile ? ` • ${selectedProfile.server}:${selectedProfile.port}/${selectedProfile.proto}` : ''}
          </div>
          <div style={{ fontSize: 12, color: 'var(--warn)', lineHeight: 1.5 }}>
            {connected || connecting
              ? 'Interface TUN lokal tidak merutekan lalu lintas ke server. Tidak ada tunnel penuh atau proteksi VPN.'
              : 'Profil dapat disimpan dan diekspor. Koneksi membutuhkan engine OpenVPN yang belum terintegrasi.'}
          </div>
          {status.state === 'error' && status.message ? <div style={{ fontSize: 12, color: 'var(--muted2)' }}>{status.message}</div> : null}
        </div>

        <div style={{ width: '100%', maxWidth: 560, display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0,1fr))', gap: 10 }}>
          <Metric label="Durasi" value={fmtDur(status.durationSec || 0)} sub="Sesi" />
          <Metric label="Download" value={fmtBytes(status.rxBytes || 0)} sub="RX" tone="var(--good)" />
          <Metric label="Upload" value={fmtBytes(status.txBytes || 0)} sub="TX" tone="var(--warn)" />
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
          {!connected && !connecting ? (
            <button className="btn-primary" onClick={connect} disabled={busy} style={{ minWidth: 160, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <Shield size={16} /> Hubungkan
            </button>
          ) : (
            <button className="btn-danger" onClick={disconnect} disabled={busy} style={{ minWidth: 160, padding: '10px 16px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <Square size={16} /> Putuskan
            </button>
          )}
        </div>
      </div>

      <div className="card" style={{ padding: 16, display: 'grid', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 800, color: 'var(--text)' }}>
          <Globe size={15} color="var(--accent)" /> Status
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 10 }}>
          <div className="card-soft" style={{ padding: 12 }}>
            <div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700 }}>Profil</div>
            <div style={{ marginTop: 4, fontSize: 13, color: 'var(--text)', fontWeight: 700 }}>{status.profileName || 'Tidak tersedia'}</div>
          </div>
          <div className="card-soft" style={{ padding: 12 }}>
            <div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700 }}>Koneksi</div>
            <div style={{ marginTop: 4, fontSize: 13, color: 'var(--text)', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Wifi size={14} color={tone} /> {label}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
