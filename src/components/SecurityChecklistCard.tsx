import { CheckSquare, RotateCcw, Shield, Square } from 'lucide-react';
import { SECURITY_CHECKLIST } from '../data/securityChecklist';
import { useChecklist } from '../hooks/useChecklist';
import { Chip, ProgressBar, SectionCard } from './ui';

export default function SecurityChecklistCard() {
  const { checked, toggle, reset, score, maxScore, percent } = useChecklist();
  const tone = percent >= 80 ? 'var(--good)' : percent >= 50 ? 'var(--warn)' : 'var(--bad)';

  return (
    <SectionCard
      title="Audit Keamanan Perangkat & Wi-Fi"
      icon={<Shield size={16} color={tone} />}
      right={
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <Chip tone={tone}>{score}/{maxScore} ({percent}%)</Chip>
          <button className="btn-ghost" onClick={reset} style={{ padding: '6px 8px' }} title="Reset checklist"><RotateCcw size={13} /></button>
        </div>
      }
    >
      <div style={{ marginBottom: 14 }}>
        <ProgressBar value={percent} color={tone} />
      </div>
      <div style={{ display: 'grid', gap: 8 }}>
        {SECURITY_CHECKLIST.map((item) => {
          const done = checked.includes(item.id);
          return (
            <button
              key={item.id}
              onClick={() => toggle(item.id)}
              className="card-soft"
              style={{
                padding: 12,
                display: 'flex',
                alignItems: 'flex-start',
                gap: 10,
                textAlign: 'left',
                borderColor: done ? 'color-mix(in srgb, var(--good) 45%, transparent)' : undefined,
              }}
            >
              {done ? <CheckSquare size={18} color="var(--good)" style={{ flexShrink: 0, marginTop: 1 }} /> : <Square size={18} color="var(--muted)" style={{ flexShrink: 0, marginTop: 1 }} />}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <span style={{ fontWeight: 800, fontSize: 13, textDecoration: done ? 'line-through' : 'none', opacity: done ? 0.75 : 1 }}>{item.title}</span>
                  <Chip>{item.category} · +{item.weight}</Chip>
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 3 }}>{item.recommendation}</div>
              </div>
            </button>
          );
        })}
      </div>
    </SectionCard>
  );
}
