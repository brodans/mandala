import CustomSelect from './CustomSelect';
import { Gauge, Play, Server, Square } from 'lucide-react';
import { SectionCard, Chip } from './ui';
import SpeedGauge from './SpeedGauge';
import type { SpeedTestServer, SpeedTestState } from '../types';

interface Props {
  state: SpeedTestState;
  serverId: string;
  setServerId: (v: string) => void;
  servers: SpeedTestServer[];
  running: boolean;
  onStart: () => void;
  onStop: () => void;
  phaseLabel: Record<string, string>;
}

export default function SpeedControlCard({ state, serverId, setServerId, servers, running, onStart, onStop, phaseLabel }: Props) {
  const server = servers.find((s) => s.id === serverId) || servers[0];
  const gaugeValue = running ? state.currentSpeedMbps : (state.downloadMbps || state.uploadMbps || state.currentSpeedMbps);
  return (
    <SectionCard title="Speed Test" icon={<Gauge size={16} />} right={<Chip>{phaseLabel[state.phase]}</Chip>}>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16, alignItems: 'center' }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, flex: '1 1 220px' }}>
          <Server size={16} color="var(--muted)" />
          <div style={{ flex: 1, minWidth: 0 }}>
            <CustomSelect
              value={serverId}
              onChange={setServerId}
              disabled={running}
              options={servers.map((s) => ({ value: s.id, label: `${s.name} — ${s.location}` }))}
            />
          </div>
        </label>
        {!running ? (
          <button className="btn-primary" onClick={onStart} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><Play size={16} /> Mulai Tes</button>
        ) : (
          <button className="btn-primary" onClick={onStop} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'linear-gradient(135deg,#dc2626,#f97316)' }}><Square size={16} /> Batal</button>
        )}
      </div>

      <div style={{ padding: '10px 0 6px' }}>
        <SpeedGauge value={gaugeValue} phase={state.phase} />
        <div style={{ textAlign: 'center', marginTop: 6, color: 'var(--muted)', fontSize: 13 }}>
          {running
            ? <span>Proses: <b style={{ color: 'var(--text)' }}>{phaseLabel[state.phase]}</b> ({Math.round(state.progress * 100)}%)</span>
            : (state.phase === 'complete' ? <span style={{ color: '#22c55e', fontWeight: 700 }}>Tes selesai</span> : <span>Tekan "Mulai Tes" untuk mengukur koneksi.</span>)}
        </div>
        {running && <div className="progress-track" style={{ marginTop: 12 }}><div className="progress-fill" style={{ width: `${Math.round(state.progress * 100)}%` }} /></div>}
        {state.error && <div style={{ marginTop: 12, padding: 12, borderRadius: 10, background: 'color-mix(in srgb, var(--bad) 12%, transparent)', border: '1px solid var(--bad)', color: 'var(--bad)', fontSize: 13 }}>{state.error}</div>}
      </div>
    </SectionCard>
  );
}
