import { CheckCircle2, Gauge } from 'lucide-react';
import { evaluateActivitySuitability } from '../lib/speedAnalytics';
import { Chip, SectionCard } from './ui';

export default function ActivitySuitabilityCard({ dlMbps, ulMbps, pingMs }: { dlMbps: number; ulMbps: number; pingMs: number }) {
  if (dlMbps <= 0 && ulMbps <= 0 && pingMs <= 0) return null;
  const items = evaluateActivitySuitability(dlMbps, ulMbps, pingMs);

  return (
    <SectionCard title="Kelayakan Aktivitas Jaringan" icon={<Gauge size={16} color="var(--accent)" />}>
      <div style={{ display: 'grid', gap: 8 }}>
        {items.map((item) => (
          <div key={item.id} className="card-soft" style={{ padding: 11, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              <CheckCircle2 size={16} color={item.color} style={{ flexShrink: 0 }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 800, fontSize: 13 }}>{item.label}</div>
                <div style={{ fontSize: 11, color: 'var(--muted2)' }}>{item.requirement}</div>
              </div>
            </div>
            <Chip tone={item.color}>{item.status}</Chip>
          </div>
        ))}
      </div>
    </SectionCard>
  );
}
