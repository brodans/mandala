import { useEffect, useState } from 'react';
import { Contact, Eye, Pause, Play, Settings, Square, PhoneCall } from 'lucide-react';
import { Chip, Metric, InfoNote } from '../components/ui';
import { useRedialer } from '../hooks/useRedialer';
import { useRedialPresets } from '../hooks/useRedialPresets';
import RedialPresetsCard from '../components/RedialPresetsCard';
import RedialSessionLogCard from '../components/RedialSessionLogCard';
import * as bridge from '../lib/bridge';

export default function RedialerTab() {
  const { number, setNumber, delay, setDelay, ring, setRing, maxRetries, setMaxRetries, status, callCount, countdown, running, start, stop } = useRedialer();
  const { presets, addPreset, removePreset, sessionLogs, recordSession, clearSessions } = useRedialPresets();
  const [hasOverlay, setHasOverlay] = useState(() => bridge.canDrawOverlays());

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
    const id = window.setInterval(() => setHasOverlay(bridge.canDrawOverlays()), 3000);
    return () => {
      window.removeEventListener('mandala-contact-picked', onContact);
      window.clearInterval(id);
    };
  }, [setNumber]);

  const statusTone =
    status === 'CALLING' ? 'var(--accent2)' :
    status === 'WAITING_TO_REDIAL' ? 'var(--warn)' :
    status === 'CALL_SUCCESS' ? 'var(--good)' :
    status === 'PAUSED' ? 'var(--muted)' : 'var(--muted)';

  return (
    <div className="fade-in" style={{ display: 'grid', gap: 16 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 21, fontWeight: 900, color: 'var(--text)' }}>Auto Redialer Pintar</h2>
          <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--muted)' }}>
            Panggil ulang otomatis saat nomor sibuk dengan layanan foreground &amp; floating overlay.
          </p>
        </div>
        <Chip tone={statusTone}>{status}</Chip>
      </div>

      {/* Target Configuration */}
      <div className="card" style={{ padding: 20 }}>
        <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--text)', marginBottom: 12 }}>Target Panggilan</div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <input
            className="input"
            type="tel"
            placeholder="Masukkan nomor tujuan"
            value={number}
            disabled={running}
            onChange={(e) => setNumber(e.target.value)}
            style={{ flex: 1 }}
          />
          <button
            onClick={() => bridge.pickContact()}
            disabled={running}
            title="Pilih dari Kontak"
            style={{
              width: 50,
              height: 48,
              borderRadius: 14,
              background: 'var(--signal-card-bg)',
              border: '1px solid var(--signal-card-border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--accent)',
              flexShrink: 0,
              opacity: running ? 0.5 : 1,
            }}
          >
            <Contact size={20} />
          </button>
        </div>
      </div>

      {/* Timing Config */}
      <div className="card" style={{ padding: 20 }}>
        <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--text)', marginBottom: 12 }}>Konfigurasi Interval</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
          <label style={{ display: 'grid', gap: 6 }}>
            <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--muted)' }}>Delay (detik)</span>
            <input className="input" type="number" min={1} max={120} value={delay} disabled={running} onChange={(e) => setDelay(Number(e.target.value || 1))} />
          </label>
          <label style={{ display: 'grid', gap: 6 }}>
            <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--muted)' }}>Durasi Ring (d)</span>
            <input className="input" type="number" min={5} max={120} value={ring} disabled={running} onChange={(e) => setRing(Number(e.target.value || 5))} />
          </label>
          <label style={{ display: 'grid', gap: 6 }}>
            <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--muted)' }}>Maks. Retry</span>
            <input className="input" type="number" min={1} max={9999} value={maxRetries} disabled={running} onChange={(e) => setMaxRetries(Number(e.target.value || 1))} />
          </label>
        </div>

        <div style={{ display: 'flex', gap: 10, marginTop: 16, flexWrap: 'wrap' }}>
          {!running ? (
            <button className="btn-primary" onClick={start} style={{ flex: 1, minWidth: 160, height: 48, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <PhoneCall size={17} /> Mulai Redial
            </button>
          ) : (
            <>
              <button
                onClick={() => bridge.toggleRedialerPause()}
                style={{
                  flex: 1,
                  minWidth: 120,
                  height: 48,
                  borderRadius: 20,
                  fontWeight: 800,
                  background: status === 'PAUSED' ? 'var(--good)' : 'var(--warn)',
                  color: 'var(--on-accent)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                }}
              >
                {status === 'PAUSED' ? <><Play size={16} /> Lanjut</> : <><Pause size={16} /> Jeda</>}
              </button>
              <button className="btn-danger" onClick={handleStop} style={{ flex: 1, minWidth: 120, height: 48, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                <Square size={16} /> Hentikan
              </button>
            </>
          )}
        </div>

        <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
          <button className="btn-ghost" onClick={() => bridge.openOverlaySettings()} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, borderColor: !hasOverlay ? 'var(--warn)' : undefined }}>
            <Eye size={15} /> Izin Overlay {!hasOverlay && '(Perlu)'}
          </button>
          <button className="btn-ghost" onClick={() => bridge.openAppSettings()} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
            <Settings size={15} /> Pengaturan Aplikasi
          </button>
        </div>
      </div>

      {/* Session Status */}
      <div className="card" style={{ padding: 20 }}>
        <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--text)', marginBottom: 12 }}>Status Sesi</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
          <Metric label="Status" value={<span style={{ fontSize: 16 }}>{status}</span>} sub={running ? 'Sesi berjalan' : 'Tidak aktif'} tone={statusTone} />
          <Metric label="Percobaan" value={callCount} sub={`Maks ${maxRetries}x`} />
          <Metric label="Countdown" value={`${countdown}s`} sub="Menuju redial berikutnya" />
          <Metric label="Target" value={<span style={{ fontSize: 15, wordBreak: 'break-all' }}>{number || '-'}</span>} sub={`Delay ${delay}s · Ring ${ring}s`} />
        </div>
        <InfoNote>
          Di Android, Auto Redialer membutuhkan izin <b>CALL_PHONE</b>, <b>READ_PHONE_STATE</b>, <b>ANSWER_PHONE_CALLS</b>, dan <b>Overlay</b> untuk widget kontrol mengambang.
        </InfoNote>
      </div>

      <RedialPresetsCard
        presets={presets}
        currentNumber={number}
        currentDelay={delay}
        currentRing={ring}
        currentMax={maxRetries}
        onApply={(p) => {
          if (p.number) setNumber(p.number);
          setDelay(p.delay);
          setRing(p.ring);
          setMaxRetries(p.maxRetries);
        }}
        onAdd={addPreset}
        onRemove={removePreset}
      />
      <RedialSessionLogCard logs={sessionLogs} onClear={clearSessions} />
    </div>
  );
}
