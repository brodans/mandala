import { useMemo } from 'react';
import { TrendingUp } from 'lucide-react';
import type { SpeedHistoryEntry } from '../lib/speedHistory';
import { computeSpeedAnalytics } from '../lib/speedAnalytics';
import { Chip, Metric, SectionCard } from './ui';

function MiniSparkline({ values, color }: { values: number[]; color: string }) {
  if (values.length < 2) return null;
  const w = 220;
  const h = 44;
  const max = Math.max(1, ...values);
  const min = Math.min(...values);
  const span = Math.max(1, max - min);
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - 4 - ((v - min) / span) * (h - 8);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 46, display: 'block' }}>
      <polyline fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" points={pts} />
    </svg>
  );
}

export default function SpeedAnalyticsCard({ history }: { history: SpeedHistoryEntry[] }) {
  const analytics = useMemo(() => computeSpeedAnalytics(history), [history]);
  if (!analytics) return null;

  const recent = [...history].slice(0, 16).reverse();

  return (
    <SectionCard
      title={`Analitik Kecepatan (${analytics.count} tes)`}
      icon={<TrendingUp size={16} color="var(--accent)" />}
      right={<Chip tone={analytics.gradeColor}>Grade {analytics.grade}</Chip>}
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10, marginBottom: 14 }}>
        <Metric label="DL Rata-rata" value={`${analytics.dlAvg}`} sub={`Med ${analytics.dlMedian} · P95 ${analytics.dlP95}`} tone="var(--good)" />
        <Metric label="UL Rata-rata" value={`${analytics.ulAvg}`} sub={`${analytics.ulMin}–${analytics.ulMax} Mbps`} tone="var(--warn)" />
        <Metric label="Ping Rata-rata" value={`${analytics.pingAvg} ms`} sub={`Jitter avg ${analytics.jitterAvg} ms`} tone="var(--accent)" />
        <Metric label="Konsistensi" value={`${analytics.consistencyPct}%`} sub={`DL ${analytics.dlMin}–${analytics.dlMax}`} />
        {analytics.bufferbloatAvg != null && (
          <Metric
            label="Bufferbloat Avg"
            value={`+${analytics.bufferbloatAvg} ms`}
            sub={`Loaded ${analytics.loadedPingAvg ?? '-'} ms`}
            tone={analytics.bufferbloatAvg < 30 ? 'var(--good)' : analytics.bufferbloatAvg < 100 ? 'var(--warn)' : 'var(--bad)'}
          />
        )}
      </div>

      {recent.length >= 2 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 10 }}>
          <div className="card-soft" style={{ padding: 12 }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--good)', marginBottom: 4 }}>Tren Download (Mbps)</div>
            <MiniSparkline values={recent.map((r) => r.downloadMbps)} color="var(--good)" />
          </div>
          <div className="card-soft" style={{ padding: 12 }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--warn)', marginBottom: 4 }}>Tren Upload (Mbps)</div>
            <MiniSparkline values={recent.map((r) => r.uploadMbps)} color="var(--warn)" />
          </div>
          {recent.some((r) => typeof r.loadedPingMs === 'number') && (
            <div className="card-soft" style={{ padding: 12 }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--accent)', marginBottom: 4 }}>Tren Loaded Ping (ms)</div>
              <MiniSparkline values={recent.filter((r) => typeof r.loadedPingMs === 'number').map((r) => r.loadedPingMs as number)} color="var(--accent)" />
            </div>
          )}
        </div>
      )}
    </SectionCard>
  );
}
