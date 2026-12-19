import { useState } from 'react';
import { Copy, Gauge, Play } from 'lucide-react';
import { DNS_PRESETS, benchmarkDohResolvers, type DohBenchResult } from '../lib/dnsPresets';
import { copyToClipboard } from '../lib/clipboard';
import { Chip, SectionCard } from './ui';

export default function DnsBenchmarkCard() {
  const [results, setResults] = useState<DohBenchResult[]>([]);
  const [loading, setLoading] = useState(false);

  const runBench = async () => {
    setLoading(true);
    try {
      setResults(await benchmarkDohResolvers('cloudflare.com'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <SectionCard
      title="Direktori & Benchmark Private DNS (DoT/DoH)"
      icon={<Gauge size={16} color="var(--accent)" />}
      right={
        <button className="btn-primary" onClick={runBench} disabled={loading} style={{ padding: '7px 12px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <Play size={13} /> {loading ? 'Menguji...' : 'Uji DoH'}
        </button>
      }
    >
      {results.length > 0 && (
        <div className="card-soft" style={{ padding: 12, marginBottom: 12 }}>
          <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--accent)', marginBottom: 8 }}>Hasil Latensi DoH (Tercepat di atas)</div>
          {results.map((r, i) => (
            <div key={r.id} className="row-divider">
              <span style={{ fontWeight: 700, fontSize: 13 }}>#{i + 1} {r.name}</span>
              <Chip tone={r.ok ? (i === 0 ? 'var(--good)' : 'var(--accent)') : 'var(--bad)'}>
                {r.ok && r.ms != null ? `${r.ms} ms` : 'Gagal / Diblokir'}
              </Chip>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: 'grid', gap: 8 }}>
        {DNS_PRESETS.map((d) => (
          <div key={d.id} className="card-soft" style={{ padding: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ fontWeight: 900, fontSize: 13.5 }}>{d.name}</div>
              <div style={{ display: 'flex', gap: 4 }}>
                {d.tags.map((t) => <Chip key={t}>{t}</Chip>)}
              </div>
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 4 }}>{d.description}</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
              <button className="btn-ghost" onClick={() => copyToClipboard(d.dotHostname, `Hostname DoT disalin`)} style={{ padding: '5px 8px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Copy size={11} /> DoT: {d.dotHostname}
              </button>
              <button className="btn-ghost" onClick={() => copyToClipboard(`${d.ipv4Primary}, ${d.ipv4Secondary}`, 'IPv4 DNS disalin')} style={{ padding: '5px 8px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Copy size={11} /> {d.ipv4Primary}
              </button>
            </div>
          </div>
        ))}
      </div>
    </SectionCard>
  );
}
