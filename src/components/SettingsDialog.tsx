import { useEffect, useState } from 'react';
import { Settings, X } from 'lucide-react';
import { notify } from '../lib/notifications';
import { isNativeAndroid, requestNotificationPermission, openDeveloperOptions, openMockLocationSettingsNative, openLocationSettings, openAppSettings } from '../lib/bridge';

interface Props { onClose: () => void; }

export default function SettingsDialog({ onClose }: Props) {
  const [message, setMessage] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.6)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }} onClick={onClose}>
      <div className="card fade-in" style={{ width: 'min(560px, 100%)', maxHeight: '88vh', overflow: 'auto', padding: 20 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 14, paddingBottom: 14, borderBottom: '1px solid var(--border-subtle)' }}>
          <div style={{ fontSize: 20, fontWeight: 900, display: 'flex', alignItems: 'center', gap: 10, color: 'var(--text)' }}><Settings size={20} color="var(--accent)" /> Pengaturan</div>
          <button className="btn-ghost" onClick={onClose} style={{ padding: 8 }} aria-label="Tutup"><X size={18} /></button>
        </div>

        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card-soft" style={{ padding: 16 }}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button className="btn-primary" onClick={async () => {
                if (isNativeAndroid()) { try { requestNotificationPermission(); } catch {} }
                const ok = await notify('Mandala Net', 'Notifikasi aktif.');
                setMessage(ok ? 'Notifikasi berhasil dikirim.' : 'Notifikasi tidak diizinkan / belum didukung.');
              }} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>Tes Notifikasi</button>
            </div>
            {message && <div style={{ marginTop: 12, fontSize: 12, color: 'var(--accent)', background:'color-mix(in srgb, var(--accent) 10%, transparent)', border:'1px solid color-mix(in srgb, var(--accent) 25%, transparent)', padding:'10px 12px', borderRadius: 10 }}>{message}</div>}
          </div>

          {isNativeAndroid() && (
            <div className="card-soft" style={{ padding: 16 }}>
              <div style={{ fontWeight: 800, marginBottom: 12 }}>Lokasi Palsu</div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button className="btn-ghost" onClick={() => { try { openDeveloperOptions(); } catch {} }} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>Opsi Pengembang</button>
                <button className="btn-primary" onClick={() => { try { openMockLocationSettingsNative(); } catch {} }} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>Pilih App Mock Location</button>
                <button className="btn-ghost" onClick={() => { try { openLocationSettings(); } catch {} }} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>Pengaturan Lokasi</button>
                <button className="btn-ghost" onClick={() => { try { openAppSettings(); } catch {} }} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>Info Aplikasi</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
