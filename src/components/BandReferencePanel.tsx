import { useMemo, useState } from 'react';
import { Radio, Search } from 'lucide-react';
import { ALL_BANDS, type RadioGen } from '../data/lteBands';
import { Chip, EmptyState, SectionCard } from './ui';

export default function BandReferencePanel() {
  const [query, setQuery] = useState('');
  const [gen, setGen] = useState<'ALL' | RadioGen>('ALL');
  const [indoOnly, setIndoOnly] = useState(false);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_BANDS.filter((b) => {
      if (gen !== 'ALL' && b.gen !== gen) return false;
      if (indoOnly && !(b.indonesiaOperators && b.indonesiaOperators.length > 0)) return false;
      if (!q) return true;
      return (
        b.band.toLowerCase().includes(q) ||
        b.name.toLowerCase().includes(q) ||
        b.downlinkMhz.toLowerCase().includes(q) ||
        b.notes.toLowerCase().includes(q) ||
        (b.indonesiaOperators || []).some((op) => op.toLowerCase().includes(q))
      );
    });
  }, [query, gen, indoOnly]);

  return (
    <SectionCard
      title={`Referensi Band 4G LTE & 5G NR (${list.length})`}
      icon={<Radio size={16} color="var(--accent)" />}
    >
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
        {(['ALL', '4G LTE', '5G NR'] as const).map((g) => (
          <button key={g} onClick={() => setGen(g)} className={`pill-tab ${gen === g ? 'active' : ''}`}>
            {g === 'ALL' ? 'Semua' : g}
          </button>
        ))}
        <button onClick={() => setIndoOnly((v) => !v)} className={`pill-tab ${indoOnly ? 'active' : ''}`}>
          Khusus Indonesia
        </button>
      </div>

      <div style={{ position: 'relative', marginBottom: 12 }}>
        <Search size={15} color="var(--muted)" style={{ position: 'absolute', left: 12, top: 13 }} />
        <input
          className="input"
          placeholder="Cari band (B3, n40, 1800, Telkomsel)..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ paddingLeft: 36 }}
        />
      </div>

      <div style={{ display: 'grid', gap: 8, maxHeight: 440, overflow: 'auto', paddingRight: 2 }}>
        {list.length === 0 ? (
          <EmptyState text="Tidak ada band yang cocok." />
        ) : (
          list.map((b) => (
            <div key={b.id} className="card-soft" style={{ padding: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontWeight: 900, fontSize: 15, color: b.gen === '5G NR' ? 'var(--accent2)' : 'var(--accent)' }}>{b.band}</span>
                  <span style={{ fontWeight: 800, fontSize: 13.5, color: 'var(--text)' }}>{b.name}</span>
                </div>
                <div style={{ display: 'flex', gap: 5 }}>
                  <Chip tone={b.gen === '5G NR' ? 'var(--accent2)' : 'var(--accent)'}>{b.gen}</Chip>
                  <Chip>{b.duplex}</Chip>
                </div>
              </div>
              <div style={{ fontSize: 12, fontFamily: 'ui-monospace, monospace', color: 'var(--text)', marginTop: 6 }}>
                DL: {b.downlinkMhz} MHz · UL: {b.uplinkMhz === '-' ? 'SDL' : `${b.uplinkMhz} MHz`}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 4 }}>{b.notes}</div>
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 8 }}>
                <Chip>ARFCN: {b.arfcnMin}–{b.arfcnMax}</Chip>
                <Chip>BW: {b.bandwidths.slice(0, 4).join('/')}{b.bandwidths.length > 4 ? '+' : ''} MHz</Chip>
                {b.indonesiaOperators?.map((op) => (
                  <Chip key={op} tone="var(--good)">{op}</Chip>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </SectionCard>
  );
}
