import { Info } from 'lucide-react';
import { SectionCard } from './ui';

const rows: Array<[string, string, string]> = [
  ['Sangat Baik', '-50 s/d -80 dBm', '#22c55e'],
  ['Baik', '-81 s/d -95 dBm', '#84cc16'],
  ['Sedang', '-96 s/d -105 dBm', '#f59e0b'],
  ['Buruk', '-106 s/d -115 dBm', '#f97316'],
  ['Sangat Buruk', '-116 dBm ke bawah', '#ef4444'],
];

export default function SignalQualityGuide() {
  return (
    <SectionCard title="Panduan Kualitas Sinyal" icon={<Info size={16} />}>
      <div style={{ display: 'grid', gap: 8 }}>
        {rows.map(([label, range, color]) => (
          <div key={label} className="card-soft" style={{ padding: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ width: 10, height: 10, borderRadius: 99, background: color }} />
              <span style={{ fontWeight: 700 }}>{label}</span>
            </div>
            <span style={{ color: '#9fb4d6', fontSize: 12, fontFamily: 'ui-monospace, Menlo, monospace' }}>{range}</span>
          </div>
        ))}
      </div>
    </SectionCard>
  );
}
