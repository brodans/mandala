import { Lightbulb } from 'lucide-react';
import { SectionCard } from './ui';

export default function TipsCard({ title = 'Tips', items }: { title?: string; items: string[] }) {
  return (
    <SectionCard title={title} icon={<Lightbulb size={16} />}>
      <div style={{ display: 'grid', gap: 8 }}>
        {items.map((item, i) => (
          <div key={i} className="card-soft" style={{ padding: 12, fontSize: 13, color: '#9fb4d6', lineHeight: 1.7 }}>
            {item}
          </div>
        ))}
      </div>
    </SectionCard>
  );
}
