import { useState } from 'react';
import CustomSelect from './CustomSelect';
import { Gauge, MapPin, Play, Server, Settings2, Square, Wifi } from 'lucide-react';
import { SectionCard, Chip } from './ui';
import SpeedGauge from './SpeedGauge';
import type { SpeedTestConfig, SpeedTestServer, SpeedTestState } from '../types';

interface Props {
  state: SpeedTestState;
  serverId: string;
  setServerId: (v: string) => void;
  servers: SpeedTestServer[];
  serverPings: Record<string, number | null>;
  config: SpeedTestConfig;
  onConfigChange: (patch: Partial<SpeedTestConfig>) => void;
  running: boolean;
  pingingServers: boolean;
  onStart: () => void;
  onStop: () => void;
  phaseLabel: Record<string, string>;
}

export default function SpeedControlCard({ state, serverId, setServerId, servers, serverPings, config, onConfigChange, running, pingingServers, onStart, onStop, phaseLabel }: Props) {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const server = servers.find((s) => s.id === serverId) || servers[0];
  const gaugeValue = running ? state.currentSpeedMbps : (state.downloadMbps || state.uploadMbps || state.currentSpeedMbps);
  const statusTone = state.phase === 'complete' ? 'var(--good)' : state.phase === 'error' ? 'var(--bad)' : running ? 'var(--accent)' : 'var(--muted)';
  return (
    <SectionCard title="Speedometer Test" icon={<Gauge size={16} />} right={<Chip tone={statusTone}>{phaseLabel[state.phase]}</Chip>}>
      <div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: 10, alignItems: 'end' }}>
          <label style={{ display: 'grid', gap: 6 }}>
            <span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700, display:'inline-flex', alignItems:'center', gap: 6 }}><Server size={13} /> Server</span>
            <CustomSelect
              value={serverId}
              onChange={setServerId}
              disabled={running}
              options={servers.map((s) => {
                const ms = serverPings[s.id];
                const ping = typeof ms === 'number' ? ` • ${ms} ms` : '';
                return { value: s.id, label: `${s.id === 'auto' ? '⚡ ' : ''}${s.name} — ${s.location}${ping}` };
              })}
            />
          </label>
          <div className="card-soft" style={{ padding: '10px 12px', minWidth: 0 }}>
            <div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700, display:'flex', alignItems:'center', gap: 6 }}><MapPin size={12} /> Server Aktif</div>
            <div style={{ marginTop: 4, fontSize: 13, fontWeight: 800, color: 'var(--text)', wordBreak: 'break-word' }}>{state.serverName || server.name}</div>
            <div style={{ marginTop: 2, fontSize: 11, color: 'var(--muted2)' }}>{server.host}</div>
          </div>
        </div>

        <div className="card-soft" style={{ padding: 10, display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--text)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Settings2 size={13} color="var(--accent)" /> Pengaturan Tes
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ fontSize: 11, color: 'var(--muted)' }}>
                ↓ {config.downloadDurationSec}s × {config.downloadThreads} thread • ↑ {config.uploadDurationSec}s × {config.uploadThreads} thread • {config.pingCount} ping
              </span>
              <button className="btn-ghost" disabled={running} onClick={() => setShowAdvanced((v) => !v)} style={{ padding: '5px 9px', fontSize: 11 }}>
                {showAdvanced ? 'Tutup' : 'Ubah'}
              </button>
            </div>
          </div>
          {showAdvanced && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))', gap: 10 }}>
              <label style={{ display: 'grid', gap: 5 }}>
                <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700 }}>Durasi Download (5–30 dtk)</span>
                <input className="input" type="number" min={5} max={30} value={config.downloadDurationSec} disabled={running} onChange={(e) => onConfigChange({ downloadDurationSec: Number(e.target.value) })} />
              </label>
              <label style={{ display: 'grid', gap: 5 }}>
                <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700 }}>Thread Download (1–8)</span>
                <input className="input" type="number" min={1} max={8} value={config.downloadThreads} disabled={running} onChange={(e) => onConfigChange({ downloadThreads: Number(e.target.value) })} />
              </label>
              <label style={{ display: 'grid', gap: 5 }}>
                <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700 }}>Durasi Upload (5–30 dtk)</span>
                <input className="input" type="number" min={5} max={30} value={config.uploadDurationSec} disabled={running} onChange={(e) => onConfigChange({ uploadDurationSec: Number(e.target.value) })} />
              </label>
              <label style={{ display: 'grid', gap: 5 }}>
                <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700 }}>Thread Upload (1–6)</span>
                <input className="input" type="number" min={1} max={6} value={config.uploadThreads} disabled={running} onChange={(e) => onConfigChange({ uploadThreads: Number(e.target.value) })} />
              </label>
              <label style={{ display: 'grid', gap: 5 }}>
                <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700 }}>Jumlah Ping (4–20)</span>
                <input className="input" type="number" min={4} max={20} value={config.pingCount} disabled={running} onChange={(e) => onConfigChange({ pingCount: Number(e.target.value) })} />
              </label>
            </div>
          )}
        </div>

        <div style={{ padding: '10px 0 4px', borderRadius: 16, background: 'linear-gradient(180deg, rgba(96,165,250,0.04), rgba(0,0,0,0))' }}>
          <SpeedGauge value={gaugeValue} phase={state.phase} />
          <div style={{ display:'flex', justifyContent:'center', gap:8, flexWrap:'wrap', marginTop: 6 }}>
            {[
              ['ping','Ping'],
              ['download','Download'],
              ['upload','Upload'],
            ].map(([k,label]) => {
              const active = state.phase === k;
              const done = (k==='ping' && (state.phase==='download'||state.phase==='upload'||state.phase==='complete')) || (k==='download' && (state.phase==='upload'||state.phase==='complete')) || (k==='upload' && state.phase==='complete');
              const color = k==='download' ? '#22c55e' : k==='upload' ? '#f59e0b' : 'var(--accent)';
              return <span key={k} className="chip" style={{ color: active||done ? color : 'var(--muted)', borderColor: active||done ? `color-mix(in srgb, ${color} 35%, transparent)` : undefined, fontWeight: 800 }}>{done ? '✓ ' : active ? '• ' : ''}{label}</span>;
            })}
          </div>
          <div style={{ textAlign: 'center', marginTop: 8, color: 'var(--muted)', fontSize: 13, lineHeight: 1.6 }}>
            {running
              ? <span>Proses: <b style={{ color: 'var(--text)' }}>{phaseLabel[state.phase]}</b> ({Math.round(state.progress * 100)}%)</span>
              : (state.phase === 'complete'
                ? <span style={{ color: 'var(--good)', fontWeight: 700 }}>Tes selesai • hasil siap dilihat</span>
                : <span>Pilih server (Auto/Terdekat) lalu tekan <b style={{ color: 'var(--text)' }}>Mulai Tes</b>.</span>)}
          </div>
          {running && <div className="progress-track" style={{ marginTop: 12 }}><div className="progress-fill" style={{ width: `${Math.round(state.progress * 100)}%`, background: state.phase === 'upload' ? '#f59e0b' : state.phase === 'download' ? '#22c55e' : 'var(--accent)' }} /></div>}
          {state.error && <div style={{ marginTop: 12, padding: 12, borderRadius: 10, background: 'color-mix(in srgb, var(--bad) 12%, transparent)', border: '1px solid var(--bad)', color: 'var(--bad)', fontSize: 13 }}>{state.error}</div>}
        </div>

        <div style={{ display:'flex', gap: 10, flexWrap:'wrap', alignItems:'center', justifyContent:'space-between' }}>
          <div style={{ display:'flex', gap: 8, flexWrap:'wrap' }}>
            <Chip tone="var(--accent)"><Wifi size={12} /> Ping {state.pingMs ? state.pingMs.toFixed(0) : '-'} ms</Chip>
            <Chip tone="#22c55e">↓ {state.downloadMbps ? state.downloadMbps.toFixed(2) : '-'} Mbps</Chip>
            <Chip tone="#f59e0b">↑ {state.uploadMbps ? state.uploadMbps.toFixed(2) : '-'} Mbps</Chip>
          </div>
          {!running ? (
            <button className="btn-primary" onClick={onStart} disabled={pingingServers} style={{ display: 'inline-flex', alignItems: 'center', gap: 10, minWidth: 170, justifyContent:'center', padding:'14px 24px', fontSize: 15, borderRadius: 999, boxShadow:'0 10px 28px color-mix(in srgb, var(--accent) 28%, transparent)' }}>
              <Play size={18} /> {pingingServers ? 'Menunggu ping selesai' : state.phase === 'complete' || state.phase === 'error' ? 'Ulangi Tes' : 'GO / Mulai Tes'}
            </button>
          ) : (
            <button className="btn-danger" onClick={onStop} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 140, justifyContent:'center', padding:'12px 20px' }}><Square size={16} /> Batal</button>
          )}
        </div>
      </div>
    </SectionCard>
  );
}
