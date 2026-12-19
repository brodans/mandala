import { History } from 'lucide-react';
import { SectionCard, EmptyState } from './ui';
import type { SpeedHistoryEntry } from '../lib/speedHistory';

export default function SpeedHistoryList({ items }: { items: SpeedHistoryEntry[] }) {
  return (
    <SectionCard title="Riwayat Speed Test" icon={<History size={16} />}>
      {items.length === 0 ? <EmptyState text="Belum ada riwayat speed test." /> : (
        <div style={{ display: 'grid', gap: 8 }}>
          {items.map((h) => (
            <div key={h.id} className="card-soft" style={{ padding: 12, display: 'grid', gridTemplateColumns: '1fr auto', gap: 10, alignItems: 'center' }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--text)' }}>{new Date(h.ts).toLocaleString('id-ID')}</div>
                <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4 }}>{h.serverName}</div>
              </div>
              <div style={{ textAlign: 'right', fontSize: 12, color: 'var(--muted)', lineHeight: 1.7 }}>
                <div><span style={{ color: 'var(--accent2)', fontWeight: 700 }}>↓ {h.downloadMbps.toFixed(1)}</span> / <span style={{ color: '#f59e0b', fontWeight: 700 }}>↑ {h.uploadMbps.toFixed(1)}</span> Mbps</div>
                <div>{h.pingMs.toFixed(0)} ms · jitter {h.jitterMs.toFixed(0)} ms · loss {h.packetLoss.toFixed(1)}%{typeof h.loadedPingMs === 'number' ? ` · loaded ${h.loadedPingMs.toFixed(0)} ms` : ''}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </SectionCard>
  );
}
