import { useState } from 'react';
import { Activity, Play } from 'lucide-react';
import { SectionCard, EmptyState } from './ui';
import { DEFAULT_PING_TARGETS, pingMultiple, type PingResult } from '../lib/ping';

export default function PingPanel() {
  const [results, setResults] = useState<PingResult[]>([]);
  const [running, setRunning] = useState(false);

  const run = async () => {
    setRunning(true);
    try {
      setResults(await pingMultiple(DEFAULT_PING_TARGETS));
    } finally {
      setRunning(false);
    }
  };

  return (
    <SectionCard
      title="Ping / Connectivity Check"
      icon={<Activity size={16} />}
      right={<button className="btn-ghost" onClick={run} disabled={running} style={{ padding: '8px 10px', display: 'inline-flex', alignItems: 'center', gap: 8 }}><Play size={14} /> {running ? 'Menguji...' : 'Tes Ping'}</button>}
    >
      {results.length === 0 ? (
        <EmptyState text="Belum ada hasil ping. Tekan Tes Ping untuk cek konektivitas." />
      ) : (
        <div style={{ display: 'grid', gap: 8 }}>
          {results.map((r) => (
            <div key={r.url + r.at} className="card-soft" style={{ padding: 12, display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.url}</div>
                <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 3 }}>{r.ok ? 'Reachable' : (r.error || 'Gagal')}</div>
              </div>
              <div style={{ fontWeight: 800, color: r.ok ? '#22c55e' : '#ef4444' }}>{r.ms.toFixed(0)} ms</div>
            </div>
          ))}
        </div>
      )}
    </SectionCard>
  );
}
