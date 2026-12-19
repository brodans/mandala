import { Smartphone } from 'lucide-react';
import type { DeviceSnapshot } from '../types';
import { SectionCard, Metric } from './ui';

export default function DeviceCard({ s }: { s: DeviceSnapshot | null }) {
  return (
    <SectionCard title="Perangkat" icon={<Smartphone size={16} />}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 12 }}>
        <Metric label="Model" value={<span style={{ fontSize: 16 }}>{s?.model || '-'}</span>} sub={s?.brand || '-'} />
        <Metric label="Manufacturer" value={<span style={{ fontSize: 16 }}>{s?.manufacturer || '-'}</span>} sub={s?.device || '-'} />
        <Metric label="Product" value={<span style={{ fontSize: 14 }}>{s?.product || '-'}</span>} sub={s?.board || '-'} />
        <Metric label="Hardware" value={<span style={{ fontSize: 14 }}>{s?.hardware || '-'}</span>} sub={s?.supportedAbis?.slice(0, 2).join(', ') || '-'} />
        <Metric label="Build ID" value={<span style={{ fontSize: 13, wordBreak: 'break-all' }}>{s?.buildId || '-'}</span>} sub={s?.fingerprint ? s.fingerprint.slice(0, 28) + '…' : '-'} />
        <Metric label="ABIs" value={<span style={{ fontSize: 13 }}>{s?.supportedAbis?.[0] || '-'}</span>} sub={s?.supportedAbis?.slice(1).join(', ') || '-'} />
      </div>
    </SectionCard>
  );
}
