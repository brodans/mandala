import { useEffect, useState } from 'react';
import { Download, Settings, Trash2, Upload, X, CheckCircle2, AlertCircle } from 'lucide-react';
import { SectionCard, InfoNote } from './ui';
import { clearAllSettings, exportSettings, importSettings, runDiagnostics, type DiagnosticResult } from '../lib/diagnostics';
import { showConfirm } from '../lib/uiDialog';
import { notify } from '../lib/notifications';
import { isNativeAndroid, requestNotificationPermission, openDeveloperOptions, openMockLocationSettingsNative, openLocationSettings, openAppSettings } from '../lib/bridge';

interface Props { onClose: () => void; }

export default function SettingsDialog({ onClose }: Props) {
  const [diag, setDiag] = useState<DiagnosticResult[]>([]);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState('');

  const run = async () => {
    setRunning(true);
    setMessage('');
    try {
      setDiag(await runDiagnostics());
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => { run(); }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const doExport = () => {
    const json = exportSettings();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mandala-settings.json';
    a.click();
    URL.revokeObjectURL(url);
    setMessage('Pengaturan diexport.');
  };

  const doImport = async () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const count = importSettings(text);
        setMessage(`Import berhasil (${count} item). Muat ulang aplikasi untuk menerapkan.`);
      } catch (e: any) {
        setMessage(`Import gagal: ${e?.message || e}`);
      }
    };
    input.click();
  };

  const doClear = async () => {
    const ok = await showConfirm('Hapus semua pengaturan lokal Mandala?', { title: 'Hapus Pengaturan', confirmText: 'Hapus', cancelText: 'Batal', tone: 'danger' });
    if (!ok) return;
    clearAllSettings();
    setMessage('Pengaturan lokal dihapus. Muat ulang aplikasi.');
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.6)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }} onClick={onClose}>
      <div className="card fade-in" style={{ width: 'min(780px, 100%)', maxHeight: '88vh', overflow: 'auto', padding: 20 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 14, paddingBottom: 14, borderBottom: '1px solid var(--border-subtle)' }}>
          <div>
            <div style={{ fontSize: 20, fontWeight: 900, display: 'flex', alignItems: 'center', gap: 10, color: 'var(--text)' }}><Settings size={20} color="var(--accent)" /> Pengaturan & Diagnostik</div>
            <div style={{ color: 'var(--muted)', fontSize: 13, marginTop: 4 }}>Kelola pengaturan lokal, notifikasi, dan cek status runtime.</div>
          </div>
          <button className="btn-ghost" onClick={onClose} style={{ padding: 8 }} aria-label="Tutup"><X size={18} /></button>
        </div>

        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card-soft" style={{ padding: 16 }}>
            <div style={{ fontWeight: 800, marginBottom: 10 }}>Aksi Pengaturan</div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button className="btn-ghost" onClick={doExport} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><Download size={15} /> Export</button>
              <button className="btn-ghost" onClick={doImport} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><Upload size={15} /> Import</button>
              <button className="btn-ghost" onClick={doClear} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: 'var(--bad)' }}><Trash2 size={15} /> Hapus Lokal</button>
              <button className="btn-primary" onClick={run} disabled={running} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>{running ? 'Memeriksa...' : 'Jalankan Diagnostik'}</button>
              <button className="btn-ghost" onClick={async () => {
                if (isNativeAndroid()) { try { requestNotificationPermission(); } catch {} }
                const ok = await notify('Mandala Net', 'Notifikasi aktif dan berfungsi ✅');
                setMessage(ok ? 'Notifikasi berhasil dikirim.' : 'Notifikasi tidak diizinkan / belum didukung di runtime ini.');
              }} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>Tes Notifikasi</button>
            </div>
            {message && <div style={{ marginTop: 12, fontSize: 12, color: 'var(--accent)', background:'color-mix(in srgb, var(--accent) 10%, transparent)', border:'1px solid color-mix(in srgb, var(--accent) 25%, transparent)', padding:'10px 12px', borderRadius: 10 }}>{message}</div>}
          </div>

          <div className="card-soft" style={{ padding: 16 }}>
            <div style={{ fontWeight: 800, marginBottom: 10 }}>Developer Options / Mock Location</div>
            <div style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.7, marginBottom: 12 }}>
              Untuk memakai lokasi palsu, aktifkan Opsi Pengembang lalu pilih <b>Mandala Net</b> sebagai aplikasi mock location.
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button className="btn-ghost" onClick={() => { try { openDeveloperOptions(); } catch {} }} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>Buka Opsi Pengembang</button>
              <button className="btn-primary" onClick={() => { try { openMockLocationSettingsNative(); } catch {} }} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>Pilih App Mock Location</button>
              <button className="btn-ghost" onClick={() => { try { openLocationSettings(); } catch {} }} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>Pengaturan Lokasi</button>
              <button className="btn-ghost" onClick={() => { try { openAppSettings(); } catch {} }} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>Info Aplikasi</button>
            </div>
            {!isNativeAndroid() && <div style={{ marginTop: 10, fontSize: 11.5, color: 'var(--warn)' }}>Tersedia penuh di build Android.</div>}
          </div>

          <div className="card-soft" style={{ padding: 16 }}>
            <div style={{ fontWeight: 800, marginBottom: 12 }}>Hasil Diagnostik</div>
            <div style={{ display: 'grid', gap: 8 }}>
              {diag.map((d) => (
                <div key={d.name} style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, padding: '10px 0', borderBottom: '1px solid var(--border-subtle)' }}>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                    {d.ok ? <CheckCircle2 size={16} color="#22c55e" /> : <AlertCircle size={16} color="#f59e0b" />}
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{d.name}</div>
                      <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 3, wordBreak: 'break-word' }}>{d.detail}</div>
                    </div>
                  </div>
                  <span className="chip" style={{ color: d.ok ? 'var(--good)' : 'var(--warn)' }}>{d.ok ? 'OK' : 'INFO'}</span>
                </div>
              ))}
            </div>
            <InfoNote>
              Diagnostik ini memeriksa runtime web/Tauri. Fitur native Android (telephony, VPN firewall, call screening, redialer) akan aktif penuh pada build Android.
            </InfoNote>
          </div>
        </div>
      </div>
    </div>
  );
}
