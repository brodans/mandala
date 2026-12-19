import { History, Trash2 } from 'lucide-react';
import type { RedialSessionLog } from '../hooks/useRedialPresets';
import { timeAgo } from '../lib/format';
import { Chip, EmptyState, SectionCard } from './ui';

export default function RedialSessionLogCard({ logs, onClear }: { logs: RedialSessionLog[]; onClear: () => void }) {
  return (
    <SectionCard
      title={`Riwayat Sesi Redial (${logs.length})`}
      icon={<History size={16} color="var(--accent)" />}
      right={
        logs.length > 0 && (
          <button onClick={onClear} style={{ color: 'var(--bad)', fontSize: 12, fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Trash2 size={13} /> Hapus
          </button>
        )
      }
    >
      {logs.length === 0 ? (
        <EmptyState text="Belum ada riwayat sesi redial." />
      ) : (
        <div style={{ display: 'grid', gap: 8, maxHeight: 280, overflow: 'auto' }}>
          {logs.map((l) => (
            <div key={l.id} className="card-soft" style={{ padding: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 800, fontSize: 13.5, fontFamily: 'ui-monospace, monospace' }}>{l.number}</div>
                <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
                  {new Date(l.timestamp).toLocaleString('id-ID')} · {timeAgo(l.timestamp)}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                <Chip>{l.attempts}×</Chip>
                <Chip tone={l.outcome === 'CALL_SUCCESS' ? 'var(--good)' : 'var(--muted)'}>{l.outcome}</Chip>
              </div>
            </div>
          ))}
        </div>
      )}
    </SectionCard>
  );
}
