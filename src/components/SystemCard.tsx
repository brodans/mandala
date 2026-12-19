import { Cpu } from 'lucide-react';
import type { DeviceSnapshot } from '../types';
import { SectionCard, Metric } from './ui';

export default function SystemCard({ s }: { s: DeviceSnapshot | null }) {
  return (
    <SectionCard title="Sistem" icon={<Cpu size={16} />}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 12 }}>
        <Metric label="OS / Android" value={<span style={{ fontSize: 16 }}>{s?.androidVersion || 'Web'}</span>} sub={`SDK ${s?.sdkInt || '-'}`} />
        <Metric label="Build" value={<span style={{ fontSize: 13, wordBreak: 'break-all' }}>{s?.buildId || '-'}</span>} sub={`Patch: ${s?.securityPatch || '-'}`} />
        <Metric label="CPU" value={<span style={{ fontSize: 14 }}>{s?.cpuModel || '-'}</span>} sub={`${s?.cpuCores || 0} cores`} />
        <Metric label="RAM" value={<span style={{ fontSize: 15 }}>{s?.totalRam || '-'}</span>} sub={s?.availRam ? `Tersedia: ${s.availRam}` : '-'} />
        <Metric label="Storage" value={<span style={{ fontSize: 15 }}>{s?.totalStorage || '-'}</span>} sub={s?.availStorage ? `Sisa: ${s.availStorage}` : '-'} />
        <Metric label="GPU" value={<span style={{ fontSize: 14 }}>{s?.gpuRenderer || '-'}</span>} sub={s?.gpuVendor || '-'} />
      </div>
      {s?.cpuFreqs && s.cpuFreqs.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <div style={{ fontSize: 12, color: '#9fb4d6', fontWeight: 700, marginBottom: 8 }}>Frekuensi CPU per Core</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {s.cpuFreqs.map((f, i) => <span key={i} className="chip">Core {i}: {f}</span>)}
          </div>
        </div>
      )}
    </SectionCard>
  );
}
