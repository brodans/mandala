import { Activity, Copy, Share2 } from 'lucide-react';
import type { SignalInfo } from '../types';
import { useSignalStats } from '../hooks/useSignalStats';
import { buildSignalSnapshotText } from '../lib/exportReport';
import { copyToClipboard } from '../lib/clipboard';
import { shareText } from '../lib/bridge';
import { Metric, SectionCard } from './ui';

export default function SignalStatsBanner({ signal }: { signal: SignalInfo }) {
  const stats = useSignalStats(signal);
  const stabilityTone = stats.stabilityPct >= 80 ? 'var(--good)' : stats.stabilityPct >= 55 ? 'var(--warn)' : 'var(--bad)';

  const handleCopy = () => copyToClipboard(buildSignalSnapshotText(signal), 'Snapshot sinyal disalin');
  const handleShare = () => shareText(buildSignalSnapshotText(signal));

  return (
    <SectionCard
      title={`Statistik Sesi Sinyal (${stats.samples} sampel)`}
      icon={<Activity size={16} color="var(--accent)" />}
      right={
        <div style={{ display: 'flex', gap: 6 }}>
          <button className="btn-ghost" onClick={handleCopy} style={{ padding: '6px 9px', display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11 }} title="Salin snapshot">
            <Copy size={13} /> Salin
          </button>
          <button className="btn-ghost" onClick={handleShare} style={{ padding: '6px 9px' }} title="Bagikan snapshot">
            <Share2 size={13} />
          </button>
        </div>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(115px, 1fr))', gap: 10 }}>
        <Metric label="Min dBm" value={`${stats.minDbm || signal.dbm}`} sub="Terlemah" tone="var(--warn)" />
        <Metric label="Rata-rata" value={`${stats.avgDbm || signal.dbm}`} sub="Session avg" tone="var(--accent)" />
        <Metric label="Max dBm" value={`${stats.maxDbm || signal.dbm}`} sub="Terkuat" tone="var(--good)" />
        <Metric label="Stabilitas" value={`${stats.stabilityPct}%`} sub={stats.stabilityPct >= 80 ? 'Stabil' : 'Fluktuatif'} tone={stabilityTone} />
      </div>
    </SectionCard>
  );
}
