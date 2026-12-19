import { useEffect, useState } from 'react';
import { Contact, Eye, Pause, Play, RefreshCw, Settings, Square, PhoneCall } from 'lucide-react';
import { Chip, Metric, InfoNote, PageHeader } from '../components/ui';
import { useRedialer } from '../hooks/useRedialer';
import { useRedialPresets } from '../hooks/useRedialPresets';
import RedialPresetsCard from '../components/RedialPresetsCard';
import RedialSessionLogCard from '../components/RedialSessionLogCard';
import * as bridge from '../lib/bridge';

export default function RedialerTab() {
  const { number, setNumber, delay, setDelay, ring, setRing, maxRetries, setMaxRetries, status, callCount, countdown, running, start, stop } = useRedialer();
  const { presets, addPreset, removePreset, sessionLogs, recordSession, clearSessions } = useRedialPresets();
  const [hasOverlay, setHasOverlay] = useState(() => bridge.canDrawOverlays());
  const [hasCallPerm, setHasCallPerm] = useState(() => {
    try { return (bridge as any).hasPermission?.('android.permission.CALL_PHONE') ?? !bridge.isNativeAndroid(); } catch { return !bridge.isNativeAndroid(); }
  });
  const [hasPhoneStatePerm, setHasPhoneStatePerm] = useState(() => {
    try { return (bridge as any).hasPermission?.('android.permission.READ_PHONE_STATE') ?? !bridge.isNativeAndroid(); } catch { return !bridge.isNativeAndroid(); }
  });

  const handleStop = () => {
    recordSession(number, callCount, status === 'CALL_SUCCESS' ? 'CALL_SUCCESS' : 'STOPPED');
    stop();
  };

  useEffect(() => {
    const onContact = (e: Event) => {
      const picked = (e as CustomEvent<string>).detail;
      if (picked) setNumber(picked);
    };
    window.addEventListener('mandala-contact-picked', onContact);
    const id = window.setInterval(() => {
      setHasOverlay(bridge.canDrawOverlays());
      try {
        setHasCallPerm((bridge as any).hasPermission?.('android.permission.CALL_PHONE') ?? !bridge.isNativeAndroid());
        setHasPhoneStatePerm((bridge as any).hasPermission?.('android.permission.READ_PHONE_STATE') ?? !bridge.isNativeAndroid());
      } catch {}
    }, 1500);
    return () => {
      window.removeEventListener('mandala-contact-picked', onContact);
      window.clearInterval(id);
    };
  }, [setNumber]);

  const statusLabel: Record<string, string> = {
    IDLE: 'SIAP',
    CALLING: 'MEMANGGIL...',
    DIALING: 'MEMANGGIL...',
    RINGING: 'BERDERING...',
    WAITING_TO_REDIAL: 'MENUNGGU REDIAL...',
    WAITING: 'MENUNGGU...',
    CALL_SUCCESS: 'TERSAMBUNG',
    FAILED: 'GAGAL',
    STOPPED: 'DIHENTIKAN',
    PAUSED: 'DIJEDA',
    MAX_REACHED: 'BATAS TERCAPAI',
  };

  const statusColor: Record<string, string> = {
    IDLE: 'var(--muted)',
    CALLING: 'var(--accent)',
    DIALING: 'var(--accent)',
    RINGING: 'var(--warn)',
    WAITING_TO_REDIAL: 'var(--warn)',
    WAITING: 'var(--muted)',
    CALL_SUCCESS: 'var(--good)',
    FAILED: 'var(--bad)',
    STOPPED: 'var(--muted)',
    PAUSED: 'var(--warn)',
    MAX_REACHED: 'var(--warn)',
  };

  return (
    <div className="fade-in" style={{ display: 'grid', gap: 16 }}>
      <PageHeader
        icon={<RefreshCw size={20} />}
        title="Auto Redialer"
        subtitle="Panggil nomor berulang kali secara otomatis sampai tersambung, untuk kebutuhan darurat atau nomor sibuk."
        right={<Chip tone={running ? 'var(--good)' : 'var(--muted)'}>{running ? 'Berjalan' : 'Idle'}</Chip>}
      />

      <div className="card" style={{ padding: 18 }}>
        <div style={{ display: 'grid', gap: 12 }}>
          <label style={{ display: 'grid', gap: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)' }}>Nomor Tujuan</span>
            <input className="input" value={number} onChange={(e) => setNumber(e.target.value)} placeholder="Contoh: 112 atau 0812xxxx" inputMode="tel" />
          </label>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0,1fr))', gap: 10 }}>
            <label style={{ display: 'grid', gap: 6 }}>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--muted)' }}>Jeda (detik)</span>
              <input className="input" type="number" min={1} max={60} value={delay} onChange={(e) => setDelay(Number(e.target.value || 1))} />
            </label>
            <label style={{ display: 'grid', gap: 6 }}>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--muted)' }}>Ring (detik)</span>
              <input className="input" type="number" min={5} max={120} value={ring} onChange={(e) => setRing(Number(e.target.value || 5))} />
            </label>
            <label style={{ display: 'grid', gap: 6 }}>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--muted)' }}>Max Retry</span>
              <input className="input" type="number" min={1} max={999} value={maxRetries} onChange={(e) => setMaxRetries(Number(e.target.value || 1))} />
            </label>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {!running ? (
              <button className="btn-primary" onClick={start} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <Play size={16} /> Mulai Auto Redial
              </button>
            ) : (
              <button className="btn-primary" onClick={handleStop} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'var(--bad)' }}>
                <Square size={16} /> Stop
              </button>
            )}
            <button className="btn-ghost" onClick={() => bridge.pickContact()} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <Contact size={16} /> Kontak
            </button>
            <button className="btn-ghost" onClick={() => { const n=(number||'').replace(/[^0-9+]/g,''); if(!n){ alert('Isi nomor dulu'); return;} window.location.href = `tel:${n}`; }} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <PhoneCall size={16} /> Tes Dial
            </button>
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
        <Metric label="Status" value={<span style={{ fontSize: 14, color: statusColor[status] || 'var(--text)' }}>{statusLabel[status] || status}</span>} sub={running ? 'Sedang berjalan' : 'Standby'} />
        <Metric label="Percobaan" value={callCount} sub={`Max ${maxRetries}x`} />
        <Metric label="Countdown" value={`${countdown}s`} sub="Siklus berikutnya" tone="var(--accent)" />
      </div>

      <div className="card" style={{ padding: 16, display:'grid', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Eye size={18} color={hasOverlay ? 'var(--good)' : 'var(--warn)'} />
            <div>
              <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--text)' }}>Izin Overlay (Floating Status)</div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                {hasOverlay ? 'Izin overlay aktif. Status redial bisa tampil di atas aplikasi lain.' : 'Izin overlay belum aktif. Aktifkan agar status panggilan terlihat saat aplikasi di background.'}
              </div>
            </div>
          </div>
          {!hasOverlay && (
            <button className="btn-ghost" onClick={() => bridge.openOverlaySettings()} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 10px' }}>
              <Settings size={14} /> Buka Izin
            </button>
          )}
        </div>

        <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap: 12, flexWrap:'wrap', paddingTop: 10, borderTop:'1px solid var(--border-subtle)' }}>
          <div style={{ display:'flex', alignItems:'center', gap: 10 }}>
            <PhoneCall size={18} color={(hasCallPerm && hasPhoneStatePerm) ? 'var(--good)' : 'var(--warn)'} />
            <div>
              <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--text)' }}>Izin Telepon (Wajib untuk Auto Redial)</div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                {(hasCallPerm && hasPhoneStatePerm)
                  ? 'Izin telepon aktif. Auto redial siap digunakan.'
                  : 'Izin CALL_PHONE / READ_PHONE_STATE belum aktif. Tanpa izin ini, panggilan otomatis tidak bisa berjalan.'}
              </div>
            </div>
          </div>
          <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
            {!(hasCallPerm && hasPhoneStatePerm) && (
              <button className="btn-primary" onClick={() => { try { bridge.requestPhonePermission(); bridge.requestNotificationPermission(); } catch {} }} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 12px' }}>
                Beri Izin Telepon
              </button>
            )}
            <button className="btn-ghost" onClick={() => { try { bridge.openAppSettings(); } catch {} }} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 12px' }}>
              Pengaturan App
            </button>
          </div>
        </div>
      </div>

      <RedialPresetsCard
        presets={presets}
        currentNumber={number}
        currentDelay={delay}
        currentRing={ring}
        currentMax={maxRetries}
        onAdd={addPreset}
        onApply={(p) => { setNumber(p.number); setDelay(p.delay); setRing(p.ring); setMaxRetries(p.maxRetries); }}
        onRemove={removePreset}
      />
      <RedialSessionLogCard logs={sessionLogs} onClear={clearSessions} />

      <InfoNote>
        <b>Catatan:</b> Fitur auto-redial melakukan panggilan telepon nyata di Android. Gunakan secara bertanggung jawab dan pastikan nomor tujuan benar. Di mode web/demo, aksi panggilan disimulasikan.
      </InfoNote>
    </div>
  );
}
