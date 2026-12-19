import { useMemo, useState } from 'react';
import { DoorOpen, Search } from 'lucide-react';
import { PORT_CATEGORIES, searchPorts } from '../data/networkPorts';
import { Chip, EmptyState, SectionCard } from './ui';

export default function PortReferenceCard() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('Semua');

  const list = useMemo(() => searchPorts(query, category), [query, category]);

  return (
    <SectionCard title={`Referensi Port TCP/UDP (${list.length})`} icon={<DoorOpen size={16} color="var(--accent)" />}>
      <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4, marginBottom: 10 }}>
        {PORT_CATEGORIES.map((c) => (
          <button key={c} onClick={() => setCategory(c)} className={`pill-tab ${category === c ? 'active' : ''}`}>
            {c}
          </button>
        ))}
      </div>
      <div style={{ position: 'relative', marginBottom: 12 }}>
        <Search size={15} color="var(--muted)" style={{ position: 'absolute', left: 12, top: 13 }} />
        <input className="input" placeholder="Cari port (443, 22, SSH, MySQL)..." value={query} onChange={(e) => setQuery(e.target.value)} style={{ paddingLeft: 36 }} />
      </div>
      <div style={{ display: 'grid', gap: 7, maxHeight: 360, overflow: 'auto', paddingRight: 2 }}>
        {list.length === 0 ? (
          <EmptyState text="Port tidak ditemukan." />
        ) : (
          list.map((p) => (
            <div key={`${p.port}-${p.protocol}`} className="card-soft" style={{ padding: 11, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                  <span style={{ fontFamily: 'ui-monospace, monospace', fontWeight: 900, fontSize: 14, color: 'var(--accent)' }}>{p.port}</span>
                  <span style={{ fontWeight: 800, fontSize: 13 }}>{p.service}</span>
                  <Chip>{p.protocol}</Chip>
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 3 }}>{p.description}</div>
              </div>
              <Chip tone={p.risk === 'Tinggi' ? 'var(--bad)' : p.risk === 'Sedang' ? 'var(--warn)' : 'var(--good)'}>
                {p.risk}
              </Chip>
            </div>
          ))
        )}
      </div>
    </SectionCard>
  );
}
