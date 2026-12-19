import { useMemo, useState } from 'react';
import { Building2, Search } from 'lucide-react';
import { searchAsn } from '../lib/asnData';
import { Chip, EmptyState, SectionCard } from './ui';

export default function AsnDirectoryCard() {
  const [query, setQuery] = useState('');
  const list = useMemo(() => searchAsn(query), [query]);

  return (
    <SectionCard title={`Direktori ISP & ASN (${list.length})`} icon={<Building2 size={16} color="var(--accent)" />}>
      <div style={{ position: 'relative', marginBottom: 12 }}>
        <Search size={15} color="var(--muted)" style={{ position: 'absolute', left: 12, top: 13 }} />
        <input className="input" placeholder="Cari ASN, ISP, atau Cloud (AS7713, Biznet, Cloudflare)..." value={query} onChange={(e) => setQuery(e.target.value)} style={{ paddingLeft: 36 }} />
      </div>
      <div style={{ display: 'grid', gap: 7, maxHeight: 300, overflow: 'auto', paddingRight: 2 }}>
        {list.length === 0 ? (
          <EmptyState text="ASN tidak ditemukan." />
        ) : (
          list.map((a) => (
            <div key={a.asn} className="card-soft" style={{ padding: 11 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div>
                  <span style={{ fontFamily: 'ui-monospace, monospace', fontWeight: 900, color: 'var(--accent)', marginRight: 6 }}>{a.asn}</span>
                  <span style={{ fontWeight: 800, fontSize: 13 }}>{a.name}</span>
                </div>
                <Chip>{a.type}</Chip>
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 3 }}>{a.country} — {a.notes}</div>
            </div>
          ))
        )}
      </div>
    </SectionCard>
  );
}
