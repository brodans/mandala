import { useEffect } from 'react';
import { CheckCheck, PhoneOff, ShieldCheck, Trash2 } from 'lucide-react';
import { Toggle, EmptyState, PageHeader, Chip } from '../components/ui';
import { useCallScreen } from '../hooks/useCallScreen';
import CallBlockStatsCard from '../components/CallBlockStatsCard';
import CallWhitelistPanel from '../components/CallWhitelistPanel';
import { timeAgo } from '../lib/format';
import * as bridge from '../lib/bridge';
import { showAlert } from '../lib/uiDialog';

export default function CallScreenTab() {
  const { enabled, setEnabled, mode, setMode, roleHeld, logs, refreshLogs, clearLogs, addDemo } = useCallScreen();
  const native = bridge.isNativeAndroid();
  const blockingActive = enabled && roleHeld && native;

  useEffect(() => {
    const refresh = () => refreshLogs();
    window.addEventListener('mandala-role-result', refresh);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('mandala-role-result', refresh);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [refreshLogs]);

  return (
    <div className="fade-in" style={{ display: 'grid', gap: 16 }}>
      <PageHeader
        icon={<ShieldCheck size={20} />}
        title="Call Screening Manager"
        right={<Chip tone={blockingActive ? 'var(--good)' : 'var(--muted)'}>{blockingActive ? 'Aktif' : enabled && !roleHeld ? 'Menunggu Izin' : 'Nonaktif'}</Chip>}
      />

      <div className="card" style={{ padding: 18, borderColor: blockingActive ? 'color-mix(in srgb, var(--accent) 40%, transparent)' : undefined }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{ width: 46, height: 46, borderRadius: 14, background: blockingActive ? 'color-mix(in srgb, var(--accent) 14%, transparent)' : 'var(--surface2)', color: blockingActive ? 'var(--accent)' : 'var(--muted)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <PhoneOff size={22} />
            </div>
            <div>
              <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text)' }}>Status Pemblokiran</div>
              <div style={{ fontSize: 12.5, color: blockingActive ? 'var(--accent)' : 'var(--muted)', marginTop: 2 }}>
                {blockingActive ? 'Sistem pemblokir AKTIF' : enabled && !roleHeld ? 'Menunggu role Call Screening' : 'Sistem pemblokir NONAKTIF'}
              </div>
            </div>
          </div>
          <Toggle
            checked={enabled}
            onChange={(next) => {
              if (!native) {
                void showAlert('Call Screening hanya dapat dijalankan oleh aplikasi Android yang memegang role sistem.', { title: 'Android Diperlukan' });
                return;
              }
              if (next && !roleHeld) {
                bridge.requestCallScreenRole();
                return;
              }
              setEnabled(next);
            }}
            label="Aktifkan pemblokiran"
          />
        </div>
      </div>

      <div className="card" style={{ padding: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <CheckCheck size={18} color={roleHeld ? 'var(--good)' : 'var(--muted)'} />
            <div>
              <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--text)' }}>Status Izin Aplikasi</div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                {roleHeld ? 'Mandala Net adalah Default Call Screening App' : 'Izin Call Screening belum diberikan'}
              </div>
            </div>
          </div>
          <span className="chip" style={{ color: roleHeld ? 'var(--good)' : 'var(--warn)', borderColor: roleHeld ? 'color-mix(in srgb, var(--good) 40%, transparent)' : 'color-mix(in srgb, var(--warn) 40%, transparent)', background: roleHeld ? 'color-mix(in srgb, var(--good) 10%, transparent)' : 'color-mix(in srgb, var(--warn) 10%, transparent)' }}>
            {roleHeld ? 'Diberikan' : 'Perlu Izin'}
          </span>
        </div>
        {!roleHeld && (
          <button className="btn-primary" onClick={() => bridge.requestCallScreenRole()} style={{ width: '100%', height: 44 }}>
            Minta Izin Sistem
          </button>
        )}
      </div>

      <div className="card" style={{ padding: 18 }}>
        <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text)', marginBottom: 6 }}>Mode Pemblokiran</div>
        <div style={{ fontSize: 12.5, color: 'var(--muted)', marginBottom: 14, lineHeight: 1.6 }}>
          Pilih mode yang dipakai saat pemblokiran aktif. Panggilan masuk akan ditolak otomatis tanpa membunyikan HP.
        </div>
        <div style={{ display: 'grid', gap: 10 }}>
          {[
            { id: 0, label: 'Blokir Semua Panggilan', desc: 'Semua panggilan masuk akan ditolak secara otomatis saat fitur aktif.' },
            { id: 1, label: 'Blokir Nomor Tidak Dikenal / Private', desc: 'Hanya nomor tanpa identitas (private/unknown) yang ditolak.' },
          ].map((opt) => (
            <label key={opt.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 12, cursor: 'pointer', padding: '12px 12px', borderRadius: 12, background: mode === opt.id ? 'color-mix(in srgb, var(--accent) 10%, transparent)' : 'transparent', border: `1px solid ${mode === opt.id ? 'color-mix(in srgb, var(--accent) 35%, transparent)' : 'var(--border-subtle)'}` }}>
              <span style={{ width: 20, height: 20, borderRadius: '50%', border: `2px solid ${mode === opt.id ? 'var(--accent)' : 'var(--muted2)'}`, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 2 }}>
                {mode === opt.id && <span style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--accent)' }} />}
              </span>
              <input type="radio" name="call-mode" checked={mode === opt.id} onChange={() => setMode(opt.id)} style={{ display: 'none' }} />
              <span>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: mode === opt.id ? 'var(--text)' : 'var(--muted)' }}>{opt.label}</div>
                <div style={{ fontSize: 11.5, color: 'var(--muted2)', marginTop: 4, lineHeight: 1.5 }}>{opt.desc}</div>
              </span>
            </label>
          ))}
        </div>
      </div>

      <CallBlockStatsCard logs={logs} />
      <CallWhitelistPanel />

      <div className="card" style={{ padding: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text)' }}>Riwayat Panggilan Diblokir</div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>Nomor yang berhasil ditolak oleh sistem</div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {!bridge.isNativeAndroid() && (
              <button className="btn-ghost" onClick={addDemo} style={{ padding: '7px 10px', fontSize: 12 }}>+ Demo</button>
            )}
            <button className="btn-ghost" onClick={clearLogs} style={{ padding: '7px 10px', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Trash2 size={14} /> Hapus
            </button>
          </div>
        </div>

        {logs.length === 0 ? (
          <EmptyState text="Belum ada panggilan yang diblokir. Log akan muncul otomatis di sini." icon={<PhoneOff size={18} />} />
        ) : (
          <div style={{ display: 'grid', gap: 8 }}>
            {logs.map((c) => (
              <div key={c.id} className="row-divider" style={{ alignItems: 'flex-start' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                  <PhoneOff size={16} color="var(--bad)" style={{ marginTop: 2, flexShrink: 0 }} />
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>{c.phoneNumber || 'Private Number'}</div>
                    <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 3 }}>
                      {c.rxtype || 'Blocked'} • Ditolak oleh sistem
                    </div>
                  </div>
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--muted2)', whiteSpace: 'nowrap' }}>{timeAgo(c.timestamp)}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
