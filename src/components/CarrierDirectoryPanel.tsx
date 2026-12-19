import { useMemo, useState } from 'react';
import { Copy, Globe2, Search } from 'lucide-react';
import { CARRIER_COUNTRIES, searchCarriers } from '../data/carriers';
import { copyToClipboard } from '../lib/clipboard';
import { Chip, EmptyState, SectionCard } from './ui';

export default function CarrierDirectoryPanel() {
  const [query, setQuery] = useState('');
  const [country, setCountry] = useState('Indonesia');

  const list = useMemo(() => searchCarriers(query, country), [query, country]);

  return (
    <SectionCard
      title={`Direktori Operator & APN (${list.length})`}
      icon={<Globe2 size={16} color="var(--accent)" />}
    >
      <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4, marginBottom: 10 }}>
        {CARRIER_COUNTRIES.map((c) => (
          <button key={c} onClick={() => setCountry(c)} className={`pill-tab ${country === c ? 'active' : ''}`}>
            {c}
          </button>
        ))}
      </div>

      <div style={{ position: 'relative', marginBottom: 12 }}>
        <Search size={15} color="var(--muted)" style={{ position: 'absolute', left: 12, top: 13 }} />
        <input
          className="input"
          placeholder="Cari operator, MCC-MNC, atau APN..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ paddingLeft: 36 }}
        />
      </div>

      <div style={{ display: 'grid', gap: 8, maxHeight: 400, overflow: 'auto', paddingRight: 2 }}>
        {list.length === 0 ? (
          <EmptyState text="Operator tidak ditemukan." />
        ) : (
          list.map((c) => (
            <div key={`${c.mcc}-${c.mnc}`} className="card-soft" style={{ padding: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontWeight: 900, fontSize: 14, color: 'var(--text)' }}>{c.brand}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{c.operator} · {c.country}</div>
                </div>
                <Chip tone="var(--accent)">{c.mcc}-{c.mnc}</Chip>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                  {c.volte && <Chip tone="var(--good)">VoLTE</Chip>}
                  {c.lteBands.map((b) => <Chip key={b}>{b}</Chip>)}
                  {c.nrBands?.map((b) => <Chip key={b} tone="var(--accent2)">{b}</Chip>)}
                </div>
                <button
                  className="btn-ghost"
                  onClick={() => copyToClipboard(c.apn, `APN "${c.apn}" disalin`)}
                  style={{ padding: '5px 9px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                >
                  <Copy size={12} /> APN: {c.apn}
                </button>
              </div>
              {c.notes && <div style={{ fontSize: 11.5, color: 'var(--muted2)', marginTop: 6 }}>{c.notes}</div>}
            </div>
          ))
        )}
      </div>
    </SectionCard>
  );
}
