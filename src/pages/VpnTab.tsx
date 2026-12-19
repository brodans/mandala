import { useEffect, useState } from 'react';
import { Globe, Power, Shield, ShieldCheck, Square, Wifi } from 'lucide-react';
import { PageHeader, Metric, Chip } from '../components/ui';
import * as bridge from '../lib/bridge';
import { showAlert } from '../lib/uiDialog';
import { notify } from '../lib/notifications';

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

const PROFILE = { name: 'Mandala VPN', server: '10.1.0.2', port: 443, proto: 'udp' as const };

export default function VpnTab() {
  const [status, setStatus] = useState(() => bridge.vpnGetStatus());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setStatus(bridge.vpnGetStatus()), 1200);
    return () => window.clearInterval(id);
  }, []);

  const connected = status.state === 'connected' || status.running;
  const connecting = status.state === 'connecting';
  const native = bridge.isNativeAndroid();

  const connect = async () => {
    if (busy) return;
    if (!native) {
      showAlert('VPN hanya tersedia di aplikasi Android Mandala Net.', { title: 'VPN' });
      return;
    }
    setBusy(true);
    try {
      bridge.vpnConnect(PROFILE);
      setStatus((s) => ({ ...s, running: true, state: 'connecting', profileName: PROFILE.name, server: PROFILE.server, message: 'Menghubungkan...' }));
      notify('VPN', 'Menghubungkan Mandala VPN...').catch(() => {});
    } finally {
      window.setTimeout(() => setBusy(false), 800);
    }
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

  const tone = connected ? 'var(--good)' : connecting ? 'var(--warn)' : status.state === 'error' ? 'var(--bad)' : 'var(--muted)';
  const label = connected ? 'TERHUBUNG' : connecting ? 'MENGHUBUNGKAN' : status.state === 'error' ? 'GAGAL' : 'TIDAK AKTIF';

  return (
    <div className="fade-in" style={{ display: 'grid', gap: 16 }}>
      <PageHeader
        icon={<ShieldCheck size={20} />}
        title="VPN"
        subtitle="Koneksi VPN cepat dengan satu tombol."
        right={<Chip tone={tone}>{label}</Chip>}
      />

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
            {connected ? 'VPN Terhubung' : connecting ? 'Menghubungkan...' : 'VPN Tidak Aktif'}
          </div>
          <div style={{ fontSize: 13, color: 'var(--muted)' }}>
            {status.profileName || PROFILE.name}{status.server ? ` • ${status.server}` : ''}
          </div>
          {status.message ? <div style={{ fontSize: 12, color: 'var(--muted2)' }}>{status.message}</div> : null}
          {!native && <div style={{ fontSize: 12, color: 'var(--warn)' }}>Tersedia di Android.</div>}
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
            <div style={{ marginTop: 4, fontSize: 13, color: 'var(--text)', fontWeight: 700 }}>{status.profileName || PROFILE.name}</div>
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
