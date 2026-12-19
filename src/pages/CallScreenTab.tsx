import { useEffect } from 'react';
import { CheckCheck, CheckCircle2, PhoneOff, Trash2 } from 'lucide-react';
import { Toggle, EmptyState } from '../components/ui';
import { useCallScreen } from '../hooks/useCallScreen';
import CallBlockStatsCard from '../components/CallBlockStatsCard';
import CallWhitelistPanel from '../components/CallWhitelistPanel';
import { timeAgo } from '../lib/format';
import * as bridge from '../lib/bridge';

export default function CallScreenTab() {
  const { enabled, setEnabled, mode, setMode, roleHeld, logs, refreshLogs, clearLogs, addDemo } = useCallScreen();

  useEffect(() => {
    const onRole = () => refreshLogs();
    window.addEventListener('mandala-role-result', onRole);
    return () => window.removeEventListener('mandala-role-result', onRole);
  }, [refreshLogs]);

  return (
    <div className="fade-in" style={{ display: 'grid', gap: 16 }}>
      <div>
        <h2 style={{ margin: 0, fontSize: 21, fontWeight: 900, color: 'var(--text)' }}>Call Screening Manager</h2>
        <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--muted)', lineHeight: 1.55 }}>
          Blokir panggilan telepon masuk secara senyap (Silent Block) agar koneksi data 4G/5G tidak terputus saat bermain game atau streaming.
        </p>
      </div>

      {/* System Role status card */}
      <div
        className="card"
        style={{
          padding: 18,
          borderColor: roleHeld ? 'var(--border)' : 'var(--bad)',
          background: roleHeld ? 'var(--surface)' : 'color-mix(in srgb, var(--bad) 8%, var(--surface))',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text)' }}>Izin Call Screening</div>
            <div style={{ fontSize: 12.5, fontWeight: 700, marginTop: 3, color: roleHeld ? 'var(--good)' : 'var(--bad)' }}>
              {bridge.isNativeAndroid()
                ? (roleHeld ? 'Sistem mengizinkan penyaringan' : 'Izin Khusus Dibutuhkan')
                : 'Mode preview web (aktif penuh di Android 10+)'}
            </div>
          </div>
          {roleHeld ? (
            <CheckCircle2 size={28} color="var(--good)" />
          ) : (
            <button
              className="btn-danger"
              onClick={() => { bridge.requestCallScreenRole(); setTimeout(refreshLogs, 1200); }}
              style={{ padding: '10px 16px', fontSize: 13, flexShrink: 0 }}
            >
              Izinkan
            </button>
          )}
        </div>
      </div>

      {/* Toggle & Block Mode card */}
      <div className="card" style={{ padding: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text)' }}>Aktifkan Pemblokir Panggilan</div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 3 }}>
              Intersepsi panggilan secara senyap di latar belakang.
            </div>
          </div>
          <Toggle checked={enabled} onChange={setEnabled} label="Aktifkan Call Blocking" />
        </div>

        {enabled && (
          <>
            <div style={{ height: 1, background: 'var(--border-subtle)', margin: '16px 0' }} />
            <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--text)', marginBottom: 10 }}>Metode Pemblokiran</div>
            <div style={{ display: 'grid', gap: 10 }}>
              {[
                { id: 0, title: 'Blokir Semua Panggilan', desc: 'Koneksi data 100% aman tidak terganggu sama sekali.' },
                { id: 1, title: 'Blokir Hanya Nomor Tidak Dikenal/Privat', desc: 'Nomor di kontak Anda tetap bisa berdering.' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => setMode(opt.id)}
                  className="card-soft"
                  style={{
                    padding: 13,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    textAlign: 'left',
                    borderColor: mode === opt.id ? 'var(--accent)' : 'var(--border-subtle)',
                  }}
                >
                  <div
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: '50%',
                      border: `2px solid ${mode === opt.id ? 'var(--accent)' : 'var(--muted)'}`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {mode === opt.id && <div style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--accent)' }} />}
                  </div>
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 800, color: 'var(--text)' }}>{opt.title}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2 }}>{opt.desc}</div>
                  </div>
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* History Log Header + List */}
      <div className="card" style={{ padding: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--text)' }}>
            Log Panggilan Terblokir ({logs.length})
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {!bridge.isNativeAndroid() && (
              <button className="btn-ghost" onClick={addDemo} style={{ padding: '6px 10px', fontSize: 11.5 }}>+ Demo</button>
            )}
            {logs.length > 0 && (
              <button onClick={clearLogs} style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--bad)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Trash2 size={14} /> Bersihkan
              </button>
            )}
          </div>
        </div>

        {logs.length === 0 ? (
          <div style={{ padding: '28px 12px', textAlign: 'center' }}>
            <CheckCheck size={42} color="var(--good)" style={{ opacity: 0.6, marginBottom: 8 }} />
            <EmptyState text="Belum ada panggilan terblokir." />
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 8 }}>
            {logs.map((l) => (
              <div key={l.id} className="card-soft" style={{ padding: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <div style={{ width: 34, height: 34, borderRadius: 10, background: 'color-mix(in srgb, var(--bad) 15%, transparent)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <PhoneOff size={16} color="var(--bad)" />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 800, fontSize: 13.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {l.phoneNumber || 'Private Number'}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
                      {new Date(l.timestamp).toLocaleString('id-ID')} · {timeAgo(l.timestamp)}
                    </div>
                  </div>
                </div>
                <span className="chip" style={{ color: 'var(--bad)', borderColor: 'color-mix(in srgb, var(--bad) 40%, transparent)' }}>
                  {l.rxtype}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <CallBlockStatsCard logs={logs} />
      <CallWhitelistPanel />
    </div>
  );
}
