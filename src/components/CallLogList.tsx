import { PhoneOff } from 'lucide-react';
import { SectionCard, EmptyState } from './ui';
import type { BlockedCall } from '../types';

export default function CallLogList({ items }: { items: BlockedCall[] }) {
  return (
    <SectionCard title="Riwayat Panggilan Diblokir" icon={<PhoneOff size={16} />}>
      {items.length === 0 ? <EmptyState text="Belum ada log panggilan diblokir." /> : (
        <div style={{ display: 'grid', gap: 8 }}>
          {items.map((l) => (
            <div key={l.id} className="card-soft" style={{ padding: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{l.phoneNumber || 'Private Number'}</div>
                <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 3 }}>{new Date(l.timestamp).toLocaleString('id-ID')}</div>
              </div>
              <span className="chip" style={{ color: 'var(--bad)', borderColor: 'var(--bad)', background: '#2a0f12' }}>{l.rxtype}</span>
            </div>
          ))}
        </div>
      )}
    </SectionCard>
  );
}
