import { useEffect, useState } from 'react';
import { Power, Shield, Square, Wifi } from 'lucide-react';
import { PageHeader, Metric, Chip } from '../components/ui';
import * as bridge from '../lib/bridge';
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

export default function VpnTab() {
  const [status, setStatus] = useState(() => bridge.vpnGetStatus());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setStatus(bridge.vpnGetStatus()), 1200);
    return () => window.clearInterval(id);
  }, []);

  const connected = status.state === 'connected';
  const connecting = status.state === 'connecting';
  const active = connected || connecting;

  const connect = () => {
    if (busy) return;
    setBusy(true);
    try {
      bridge.vpnConnect({ name: 'Mandala VPN', server: '', port: 0, proto: 'udp' });
      setStatus((s) => ({ ...s, state: 'connecting', running: true, message: 'Menyiapkan VPN...' }));
      notify('VPN', 'VPN sedang disiapkan.').catch(() => {});
    } finally {
      window.setTimeout(() => { setBusy(false); setStatus(bridge.vpnGetStatus()); }, 800);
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
      window.setTimeout(() => { setBusy(false); setStatus(bridge.vpnGetStatus()); }, 600);
    }
  };

  const tone = connected ? 'var(--accent)' : connecting ? 'var(--warn)' : status.state === 'error' ? 'var(--bad)' : 'var(--muted)';
  const label = connected ? 'TERHUBUNG' : connecting ? 'MENGHUBUNGKAN' : status.state === 'error' ? 'GAGAL' : 'TERPUTUS';

  return (
    <div className="fade-in" style={{ display: 'grid', gap: 16 }}>
      <PageHeader
        icon={<Shield size={20} />}
        title="VPN"
        right={<Chip tone={tone}>{label}</Chip>}
      />

      <div className="signal-hero-card vpn-hero" style={{ padding: 'clamp(20px, 5vw, 30px)', display: 'grid', gap: 18, justifyItems: 'center', textAlign: 'center' }}>
        <div style={{
          width: 168, height: 168, borderRadius: 999, display: 'grid', placeItems: 'center',
          background: connected ? 'color-mix(in srgb, var(--accent) 10%, transparent)' : connecting ? 'color-mix(in srgb, var(--warn) 10%, transparent)' : 'color-mix(in srgb, var(--surface-variant) 28%, transparent)',
          border: `2px solid ${connected ? 'color-mix(in srgb, var(--accent) 42%, transparent)' : connecting ? 'color-mix(in srgb, var(--warn) 42%, transparent)' : 'var(--border)'}`,
          boxShadow: connected ? '0 0 0 12px color-mix(in srgb, var(--accent) 6%, transparent)' : 'none',
          transition: 'all .25s ease',
        }}>
          <button
            onClick={active ? disconnect : connect}
            disabled={busy}
            style={{
              width: 132, height: 132, borderRadius: 999, border: 'none', cursor: busy ? 'default' : 'pointer',
              background: connected ? 'linear-gradient(180deg, var(--accent), var(--accent-strong))' : connecting ? 'linear-gradient(180deg, var(--warn), var(--warn-solid))' : 'linear-gradient(180deg, var(--surface-variant), var(--surface2))',
              color: connected ? 'var(--on-accent)' : 'var(--text)',
              display: 'grid', placeItems: 'center', alignContent: 'center', gap: 8,
              boxShadow: '0 12px 28px rgba(0,0,0,0.22)',
              transition: 'transform .12s ease, opacity .2s ease',
              opacity: busy ? 0.8 : 1,
            }}
            aria-label={active ? 'Putuskan VPN' : 'Hubungkan VPN'}
          >
            <Power size={42} />
            <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: 0.5 }}>{active ? 'STOP' : 'START'}</span>
          </button>
        </div>

        <div style={{ display: 'grid', gap: 6 }}>
          <div style={{ fontSize: 'clamp(22px, 5vw, 28px)', fontWeight: 900, color: connected ? 'var(--accent)' : 'var(--text)' }}>
            {connected ? 'Terhubung' : connecting ? 'Menghubungkan...' : status.state === 'error' ? 'Gagal Terhubung' : 'Tidak Terhubung'}
          </div>
          <div style={{ fontSize: 13, color: 'var(--muted)' }}>
            {status.message || (connected ? 'Sesi VPN aktif.' : 'Ketuk tombol untuk menghubungkan.')}
          </div>
        </div>

        <div style={{ width: '100%', maxWidth: 560, display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
          <Metric label="Durasi" value={fmtDur(status.durationSec || 0)} sub="waktu sesi" />
          <Metric label="Download" value={fmtBytes(status.rxBytes || 0)} sub="diterima" tone="var(--accent)" />
          <Metric label="Upload" value={fmtBytes(status.txBytes || 0)} sub="dikirim" tone="var(--accent)" />
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
          {!active ? (
            <button className="btn-primary" onClick={connect} disabled={busy} style={{ minHeight: 44, minWidth: 170, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <Shield size={16} /> Hubungkan
            </button>
          ) : (
            <button className="btn-danger" onClick={disconnect} disabled={busy} style={{ minHeight: 44, minWidth: 170, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <Square size={16} /> Putuskan
            </button>
          )}
        </div>
      </div>

      <div className="card" style={{ padding: 16, display: 'grid', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 800, color: 'var(--text)' }}>
          <Wifi size={15} color={tone} /> Status Koneksi
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 10 }}>
          <div className="card-soft" style={{ padding: 12 }}>
            <div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700 }}>Status</div>
            <div style={{ marginTop: 4, fontSize: 13, color: 'var(--text)', fontWeight: 700 }}>{label}</div>
          </div>
          <div className="card-soft" style={{ padding: 12 }}>
            <div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700 }}>Sesi</div>
            <div style={{ marginTop: 4, fontSize: 13, color: 'var(--text)', fontWeight: 700, overflowWrap: 'anywhere' }}>{status.profileName || status.server || 'Mandala VPN'}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
