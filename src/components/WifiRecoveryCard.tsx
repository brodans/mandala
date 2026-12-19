import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Router,
  ShieldCheck,
  Wifi,
  WifiOff,
  Wrench,
} from 'lucide-react';
import { SectionCard, Metric, Chip, InfoNote, EmptyState } from './ui';
import {
  getWifiRecoveryInfo,
  isNativeAndroid,
  isWifiRecoveryNative,
  openWifiPanel,
  openWifiSettings,
  reconnectWifiNative,
  setWifiEnabledNative,
  type WifiRecoveryInfo,
} from '../lib/bridge';
import { showToast } from '../lib/toast';
import { addAppLog } from '../lib/logs';

function yn(v: boolean | undefined): string {
  return v ? 'Ya' : 'Tidak';
}

function qualityLabel(info: WifiRecoveryInfo): { label: string; tone: string } {
  if (!info.wifiEnabled) return { label: 'Wi-Fi Mati', tone: 'var(--bad)' };
  if (!info.connectedWifi) return { label: 'Tidak Terhubung', tone: 'var(--warn)' };
  if (info.captivePortal) return { label: 'Portal Captive', tone: 'var(--warn)' };
  if (info.validated && info.internetCapable) return { label: 'Internet OK', tone: 'var(--good)' };
  if (info.internetCapable) return { label: 'Terhubung (Belum Tervalidasi)', tone: 'var(--warn)' };
  return { label: 'Terhubung Tanpa Internet', tone: 'var(--bad)' };
}

export default function WifiRecoveryCard() {
  const [info, setInfo] = useState<WifiRecoveryInfo | null>(null);
  const [busy, setBusy] = useState('');
  const native = isNativeAndroid();
  const supported = isWifiRecoveryNative();

  const refresh = () => {
    setInfo(getWifiRecoveryInfo());
  };

  useEffect(() => {
    refresh();
    const t = window.setInterval(refresh, 4000);
    return () => window.clearInterval(t);
  }, []);

  const runAction = async (name: string, fn: () => { ok: boolean; message: string }) => {
    setBusy(name);
    try {
      const res = fn();
      showToast(res.message, res.ok ? 'success' : 'warn');
      addAppLog(res.ok ? 'info' : 'warn', 'Wi-Fi Recovery', `${name}: ${res.message}`);
      window.setTimeout(refresh, 800);
      window.setTimeout(refresh, 2200);
    } finally {
      setBusy('');
    }
  };

  const q = info ? qualityLabel(info) : null;

  return (
    <SectionCard
      title="Diagnostik & Pemulihan Wi-Fi"
      icon={<Wrench size={16} color="var(--accent)" />}
      right={
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {q && <Chip tone={q.tone}>{q.label}</Chip>}
          <button className="btn-ghost" onClick={refresh} style={{ padding: '7px 10px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <RefreshCw size={13} /> Refresh
          </button>
        </div>
      }
    >
      {!native && (
        <EmptyState icon={<WifiOff size={20} />} text="Diagnostik Wi-Fi native tersedia di aplikasi Android. Di browser, gunakan panel Wi-Fi sistem perangkat." />
      )}

      {native && !supported && (
        <InfoNote>Bridge Wi-Fi recovery belum tersedia pada build Android ini. Perbarui APK untuk mengaktifkan diagnostik native.</InfoNote>
      )}

      {info && (
        <div style={{ display: 'grid', gap: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10 }}>
            <Metric label="Wi-Fi Adapter" value={info.wifiEnabled ? 'Aktif' : 'Mati'} sub={info.connectedWifi ? `Terhubung ke ${info.ssid || '(hidden)'}` : 'Tidak terhubung'} tone={info.wifiEnabled ? 'var(--good)' : 'var(--bad)'} />
            <Metric label="Validasi Internet" value={info.validated ? 'Tervalidasi' : 'Belum'} sub={info.captivePortal ? 'Captive portal terdeteksi' : info.internetCapable ? 'Koneksi internet tersedia' : 'Tidak ada internet'} tone={info.validated ? 'var(--good)' : info.captivePortal ? 'var(--warn)' : 'var(--bad)'} />
            <Metric label="Sinyal / Link" value={info.connectedWifi ? `${info.rssi} dBm` : '-'} sub={info.connectedWifi ? `${info.linkSpeed} Mbps · CH ${info.channel || '-'} · ${info.frequency || '-'} MHz` : 'Tidak ada link Wi-Fi'} tone={info.connectedWifi ? (info.rssi >= -60 ? 'var(--good)' : info.rssi >= -75 ? 'var(--warn)' : 'var(--bad)') : 'var(--muted)'} />
            <Metric label="IP / Gateway" value={info.ipAddresses[0] || '-'} sub={info.gateway ? `Gateway ${info.gateway}` : 'Gateway tidak diketahui'} />
          </div>

          <div className="card-soft" style={{ padding: 12, display: 'grid', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Router size={15} color="var(--accent)" />
              <strong style={{ fontSize: 13 }}>Detail Jaringan</strong>
              {info.captivePortal && <Chip tone="var(--warn)">Captive Portal</Chip>}
              {info.airplaneMode && <Chip tone="var(--warn)">Mode Pesawat</Chip>}
              {info.metered && <Chip>Metered</Chip>}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8, fontSize: 12, color: 'var(--muted)' }}>
              <div><span style={{ color: 'var(--muted2)' }}>SSID/BSSID:</span> <span style={{ color: 'var(--text)' }}>{info.ssid || '-'} / {info.bssid || '-'}</span></div>
              <div><span style={{ color: 'var(--muted2)' }}>Transport aktif:</span> <span style={{ color: 'var(--text)' }}>{info.activeTransport || '-'}</span></div>
              <div><span style={{ color: 'var(--muted2)' }}>DNS:</span> <span style={{ color: 'var(--text)', wordBreak: 'break-word' }}>{info.dnsServers.length ? info.dnsServers.join(', ') : '-'}</span></div>
              <div><span style={{ color: 'var(--muted2)' }}>Interface:</span> <span style={{ color: 'var(--text)' }}>{info.interfaceName || '-'}</span></div>
              <div><span style={{ color: 'var(--muted2)' }}>Domain:</span> <span style={{ color: 'var(--text)' }}>{info.domains || '-'}</span></div>
              <div><span style={{ color: 'var(--muted2)' }}>Data seluler:</span> <span style={{ color: 'var(--text)' }}>{yn(info.mobileDataEnabled)}</span></div>
              <div><span style={{ color: 'var(--muted2)' }}>Izin lokasi:</span> <span style={{ color: 'var(--text)' }}>{yn(info.locationPermission)}</span></div>
              <div><span style={{ color: 'var(--muted2)' }}>Diperbarui:</span> <span style={{ color: 'var(--text)' }}>{new Date(info.timestamp).toLocaleTimeString('id-ID')}</span></div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              className="btn-primary"
              disabled={!!busy || !supported}
              onClick={() => runAction('Sambung ulang', () => reconnectWifiNative())}
              style={{ padding: '9px 12px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Activity size={14} /> {busy === 'Sambung ulang' ? 'Memproses...' : 'Sambung Ulang Wi-Fi'}
            </button>
            <button
              className="btn-ghost"
              disabled={!!busy || !supported}
              onClick={() => runAction(info.wifiEnabled ? 'Nonaktifkan Wi-Fi' : 'Aktifkan Wi-Fi', () => setWifiEnabledNative(!info.wifiEnabled))}
              style={{ padding: '9px 12px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              {info.wifiEnabled ? <WifiOff size={14} /> : <Wifi size={14} />} {info.wifiEnabled ? 'Matikan Wi-Fi' : 'Nyalakan Wi-Fi'}
            </button>
            <button
              className="btn-ghost"
              onClick={() => { openWifiPanel(); }}
              style={{ padding: '9px 12px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <ShieldCheck size={14} /> Panel Wi-Fi
            </button>
            <button
              className="btn-ghost"
              onClick={() => { openWifiSettings(); }}
              style={{ padding: '9px 12px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Wifi size={14} /> Pengaturan Wi-Fi
            </button>
          </div>

          {info.captivePortal && (
            <div style={{ padding: 10, borderRadius: 12, background: 'var(--warn-bg)', border: '1px solid var(--warn-border)', color: 'var(--warn-text)', fontSize: 12.5, display: 'flex', gap: 8, alignItems: 'flex-start' }}>
              <AlertTriangle size={15} style={{ marginTop: 1, flexShrink: 0 }} />
              <span>Portal captive/login hotspot terdeteksi. Buka browser atau panel Wi-Fi untuk menyelesaikan login sebelum internet tervalidasi.</span>
            </div>
          )}
          {info.wifiEnabled && info.connectedWifi && !info.validated && !info.captivePortal && (
            <div style={{ padding: 10, borderRadius: 12, background: 'color-mix(in srgb, var(--bad) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--bad) 28%, transparent)', color: 'var(--text)', fontSize: 12.5, display: 'flex', gap: 8, alignItems: 'flex-start' }}>
              <AlertTriangle size={15} color="var(--bad)" style={{ marginTop: 1, flexShrink: 0 }} />
              <span>Jaringan Wi-Fi terhubung tetapi belum tervalidasi. Coba sambung ulang, periksa DNS/gateway, atau matikan-nyalakan Wi-Fi.</span>
            </div>
          )}
          {info.validated && info.connectedWifi && (
            <div style={{ padding: 10, borderRadius: 12, background: 'color-mix(in srgb, var(--good) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--good) 28%, transparent)', color: 'var(--text)', fontSize: 12.5, display: 'flex', gap: 8, alignItems: 'flex-start' }}>
              <CheckCircle2 size={15} color="var(--good)" style={{ marginTop: 1, flexShrink: 0 }} />
              <span>Koneksi Wi-Fi aktif dan tervalidasi oleh sistem Android.</span>
            </div>
          )}
        </div>
      )}

      <InfoNote>
        Diagnostik ini membaca status adapter, transport, DNS/gateway, captive portal, dan validasi jaringan dari API Android secara lokal.
        Aksi pemulihan (sambung ulang / toggle Wi-Fi) bersifat defensif untuk perangkat Anda sendiri; pada Android 10+ kontrol langsung bisa dibatasi sistem, sehingga aplikasi akan mengarahkan ke panel resmi bila diperlukan.
      </InfoNote>
    </SectionCard>
  );
}
