import { Metric } from './ui';
import type { SpeedTestState } from '../types';

export default function SpeedResultCards({ state }: { state: SpeedTestState }) {
  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 12 }}>
        <Metric label="Ping" value={`${state.pingMs.toFixed(0)} ms`} sub="Latency" tone="var(--accent)" />
        <Metric label="Jitter" value={`${state.jitterMs.toFixed(0)} ms`} sub="Variasi ping" tone="#a78bfa" />
        <Metric label="Download" value={`${state.downloadMbps.toFixed(2)}`} sub="Mbps" tone="var(--accent2)" />
        <Metric label="Upload" value={`${state.uploadMbps.toFixed(2)}`} sub="Mbps" tone="#f59e0b" />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 12 }}>
        <Metric label="Packet Loss" value={`${state.packetLoss.toFixed(1)}%`} sub="Perkiraan kehilangan paket" tone={state.packetLoss > 5 ? '#ef4444' : '#22c55e'} />
        <Metric label="Server" value={<span style={{ fontSize: 15 }}>{state.serverName || '-'}</span>} sub="Hasil tes" />
      </div>
    </>
  );
}
