import { useMemo } from 'react';
import { BarChart3 } from 'lucide-react';
import type { BlockedCall } from '../types';
import { Metric, SectionCard } from './ui';

export default function CallBlockStatsCard({ logs }: { logs: BlockedCall[] }) {
  const stats = useMemo(() => {
    const now = Date.now();
    const today = logs.filter((l) => now - l.timestamp < 86400_000).length;
    const week = logs.filter((l) => now - l.timestamp < 7 * 86400_000).length;
    const privateCount = logs.filter((l) => {
      const n = (l.phoneNumber || '').toLowerCase();
      return !n || n.includes('private') || n.includes('unknown');
    }).length;
    const counts = new Map<string, number>();
    for (const l of logs) {
      const key = l.phoneNumber || 'Private Number';
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
    return { total: logs.length, today, week, privateCount, top };
  }, [logs]);

  if (!logs.length) return null;

  return (
    <SectionCard title="Statistik Pemblokiran Panggilan" icon={<BarChart3 size={16} color="var(--accent)" />}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 10, marginBottom: stats.top.length ? 12 : 0 }}>
        <Metric label="Total" value={stats.total} sub="Semua log" tone="var(--bad)" />
        <Metric label="24 Jam" value={stats.today} sub="Hari ini" tone="var(--warn)" />
        <Metric label="7 Hari" value={stats.week} sub="Minggu ini" tone="var(--accent)" />
        <Metric label="Nomor Privat" value={stats.privateCount} sub="Unknown/Hidden" />
      </div>

      {stats.top.length > 0 && (
        <div className="card-soft" style={{ padding: 12 }}>
          <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--muted)', marginBottom: 8, textTransform: 'uppercase' }}>Nomor Paling Sering Ditolak</div>
          {stats.top.map(([num, cnt]) => (
            <div key={num} className="row-divider">
              <span style={{ fontSize: 12.5, fontWeight: 700, fontFamily: 'ui-monospace, monospace' }}>{num}</span>
              <span className="chip" style={{ color: 'var(--bad)' }}>{cnt}×</span>
            </div>
          ))}
        </div>
      )}
    </SectionCard>
  );
}
