import { useCallback, useEffect, useState } from 'react';
import { ExternalLink, Info, RefreshCw, Zap } from 'lucide-react';
import BandReferencePanel from '../components/BandReferencePanel';
import CarrierDirectoryPanel from '../components/CarrierDirectoryPanel';
import SecretCodesPanel from '../components/SecretCodesPanel';
import NetworkModeDecoder from '../components/NetworkModeDecoder';
import * as bridge from '../lib/bridge';

interface Props { onInfoClick?: () => void; }

export default function ForceTab({ onInfoClick }: Props) {
  const [mode, setMode] = useState('Memuat...');
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(() => {
    setLoading(true);
    try { setMode(bridge.getNetworkMode()); }
    finally { setTimeout(() => setLoading(false), 180); }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const lines = mode.split('\n').filter(Boolean);

  return (
    <div className="fade-in" style={{ display: 'grid', gap: 18 }}>
      <div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: 21, fontWeight: 900, color: 'var(--text)' }}>Force Network (Lock 4G/5G)</h2>
          {onInfoClick && (
            <button className="btn-ghost" onClick={onInfoClick} style={{ padding: '7px 10px' }} aria-label="Panduan Kunci Jaringan">
              <Info size={16} />
            </button>
          )}
        </div>
        <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--muted)', lineHeight: 1.55 }}>
          Kunci jaringan ke mode LTE Only (4G) atau NR Only (5G) untuk koneksi internet super cepat dan stabil.
        </p>
      </div>

      {/* Status Card matching Kotlin ForceNetworkTab */}
      <div className="card" style={{ padding: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 6 }}>
          <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text)' }}>Tipe Jaringan Prioritas Aktif</div>
          <button
            onClick={refresh}
            style={{ width: 36, height: 36, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent)' }}
            title="Refresh"
          >
            <RefreshCw size={18} className={loading ? 'spin' : ''} />
          </button>
        </div>
        <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 14 }}>
          Konfigurasi mode jaringan (Preferred Network Type) saat ini dari pengaturan sistem Android Anda:
        </div>
        <div className="card-soft" style={{ padding: 14, display: 'grid', gap: 8 }}>
          {lines.map((line, i) => {
            const isLocked = line.includes('Kunci 4G') || line.includes('Kunci 5G') || line.includes('only');
            return (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ width: 9, height: 9, borderRadius: '50%', background: isLocked ? 'var(--good)' : 'var(--accent)', flexShrink: 0 }} />
                <span style={{ fontSize: 13, fontWeight: 700, color: isLocked ? 'var(--good)' : 'var(--text)' }}>
                  {line.replace(/^•\s*/, '')}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Action Buttons Card */}
      <div className="card" style={{ padding: 20, display: 'grid', gap: 12 }}>
        <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text)', marginBottom: 2 }}>Metode Penguncian Jaringan</div>

        <button
          className="btn-primary"
          onClick={() => bridge.openRadioInfo()}
          style={{ width: '100%', height: 48, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: 14 }}
        >
          <ExternalLink size={17} /> Buka Menu Rahasia (Radio Info)
        </button>

        <button
          className="btn-success"
          onClick={() => bridge.openNetworkSettings()}
          style={{ width: '100%', height: 48, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: 14 }}
        >
          <Zap size={17} /> Buka Pengaturan Seluler
        </button>
      </div>

      {/* Guide Card */}
      <div className="card" style={{ padding: 18 }}>
        <div style={{ fontSize: 13.5, fontWeight: 800, marginBottom: 10 }}>Cara Mengunci 4G / 5G</div>
        <div style={{ display: 'grid', gap: 8, fontSize: 12.5, color: 'var(--muted)', lineHeight: 1.65 }}>
          <div>1. Tekan <b style={{ color: 'var(--text)' }}>Buka Menu Rahasia (Radio Info)</b>.</div>
          <div>2. Pilih <b style={{ color: 'var(--text)' }}>Phone Information</b> (SIM 1 atau SIM 2).</div>
          <div>3. Pada <i>Set preferred network type</i>, pilih <b style={{ color: 'var(--accent)' }}>LTE only</b> atau <b style={{ color: 'var(--accent)' }}>NR only</b>.</div>
          <div>4. Jika ROM memblokir menu rahasia, gunakan tombol <b style={{ color: 'var(--text)' }}>Buka Pengaturan Seluler</b> sebagai alternatif.</div>
        </div>
      </div>

      <NetworkModeDecoder />
      <SecretCodesPanel />
      <BandReferencePanel />
      <CarrierDirectoryPanel />
    </div>
  );
}
