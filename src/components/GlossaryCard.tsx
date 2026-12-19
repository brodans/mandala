import { useMemo, useState } from 'react';
import { BookOpen, Search } from 'lucide-react';
import { GLOSSARY_CATEGORIES, searchGlossary } from '../data/networkGlossary';
import { Chip, EmptyState, SectionCard } from './ui';

export default function GlossaryCard() {
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<string>('Semua');

  const list = useMemo(() => searchGlossary(query, cat), [query, cat]);

  return (
    <SectionCard title={`Glosarium Jaringan & RF (${list.length})`} icon={<BookOpen size={16} color="var(--accent)" />}>
      <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4, marginBottom: 10 }}>
        {GLOSSARY_CATEGORIES.map((c) => (
          <button key={c} onClick={() => setCat(c)} className={`pill-tab ${cat === c ? 'active' : ''}`}>
            {c}
          </button>
        ))}
      </div>
      <div style={{ position: 'relative', marginBottom: 12 }}>
        <Search size={15} color="var(--muted)" style={{ position: 'absolute', left: 12, top: 13 }} />
        <input className="input" placeholder="Cari istilah (RSRP, SINR, CGNAT, DFS)..." value={query} onChange={(e) => setQuery(e.target.value)} style={{ paddingLeft: 36 }} />
      </div>
      <div style={{ display: 'grid', gap: 8, maxHeight: 380, overflow: 'auto', paddingRight: 2 }}>
        {list.length === 0 ? (
          <EmptyState text="Istilah tidak ditemukan." />
        ) : (
          list.map((g) => (
            <div key={g.term} className="card-soft" style={{ padding: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 900, fontSize: 13.5, color: 'var(--accent)' }}>{g.term}</span>
                <Chip>{g.category}</Chip>
              </div>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text)', marginTop: 4 }}>{g.short}</div>
              <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 3, lineHeight: 1.55 }}>{g.detail}</div>
            </div>
          ))
        )}
      </div>
    </SectionCard>
  );
}
