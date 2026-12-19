import { ScrollText } from 'lucide-react';
import { SectionCard, EmptyState, Chip } from './ui';
import { formatLogLevel, logLevelColor, type AppLogEntry } from '../lib/logs';

export default function AppLogList({ items }: { items: AppLogEntry[] }) {
  return (
    <SectionCard title="App Event Log" icon={<ScrollText size={16} />}>
      {items.length === 0 ? <EmptyState text="Belum ada event log." /> : (
        <div style={{ display: 'grid', gap: 8 }}>
          {items.map((l) => (
            <div key={l.id} className="card-soft" style={{ padding: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ width: 8, height: 8, borderRadius: 99, background: logLevelColor(l.level) }} />
                  <span style={{ fontWeight: 800, fontSize: 12 }}>{formatLogLevel(l.level)}</span>
                  <Chip>{l.source}</Chip>
                </div>
                <span style={{ fontSize: 11, color: 'var(--muted2)' }}>{new Date(l.ts).toLocaleString('id-ID')}</span>
              </div>
              <div style={{ fontSize: 13, color: '#dbe4f2', lineHeight: 1.6 }}>{l.message}</div>
            </div>
          ))}
        </div>
      )}
    </SectionCard>
  );
}
