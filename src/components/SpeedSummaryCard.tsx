import { Gauge } from 'lucide-react';
import { SectionCard, Metric } from './ui';
import type { SpeedHistoryEntry } from '../lib/speedHistory';

export default function SpeedSummaryCard({ latest }: { latest?: SpeedHistoryEntry }) {
  return (
    <SectionCard title="Ringkasan Speed Terakhir" icon={<Gauge size={16} />}>
      {!latest ? (
        <div style={{ color: '#8ea3c0', fontSize: 13 }}>Belum ada hasil speed test.</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 12 }}>
          <Metric label="Download" value={`${latest.downloadMbps.toFixed(2)} Mbps`} sub={new Date(latest.ts).toLocaleString('id-ID')} tone="#22d3ee" />
          <Metric label="Upload" value={`${latest.uploadMbps.toFixed(2)} Mbps`} sub={latest.serverName} tone="#f59e0b" />
          <Metric label="Ping" value={`${latest.pingMs.toFixed(0)} ms`} sub={`Jitter ${latest.jitterMs.toFixed(0)} ms`} />
          <Metric label="Packet Loss" value={`${latest.packetLoss.toFixed(1)}%`} sub="Estimasi" tone={latest.packetLoss > 5 ? '#ef4444' : '#22c55e'} />
        </div>
      )}
    </SectionCard>
  );
}
