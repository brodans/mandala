import { useMemo, useState } from 'react';
import { Code2, Search } from 'lucide-react';
import { HTTP_STATUS_CODES, statusGroupColor } from '../data/httpStatusCodes';
import { Chip, EmptyState, SectionCard } from './ui';

export default function HttpStatusCard() {
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<'ALL' | '1xx' | '2xx' | '3xx' | '4xx' | '5xx'>('ALL');

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return HTTP_STATUS_CODES.filter((s) => {
      if (group !== 'ALL' && s.group !== group) return false;
      if (!q) return true;
      return String(s.code).includes(q) || s.title.toLowerCase().includes(q) || s.meaning.toLowerCase().includes(q);
    });
  }, [query, group]);

  return (
    <SectionCard title={`Kode Status HTTP (${list.length})`} icon={<Code2 size={16} color="var(--accent)" />}>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
        {(['ALL', '1xx', '2xx', '3xx', '4xx', '5xx'] as const).map((g) => (
          <button key={g} onClick={() => setGroup(g)} className={`pill-tab ${group === g ? 'active' : ''}`}>
            {g === 'ALL' ? 'Semua' : g}
          </button>
        ))}
      </div>
      <div style={{ position: 'relative', marginBottom: 12 }}>
        <Search size={15} color="var(--muted)" style={{ position: 'absolute', left: 12, top: 13 }} />
        <input className="input" placeholder="Cari kode (204, 403, timeout)..." value={query} onChange={(e) => setQuery(e.target.value)} style={{ paddingLeft: 36 }} />
      </div>
      <div style={{ display: 'grid', gap: 7, maxHeight: 340, overflow: 'auto', paddingRight: 2 }}>
        {list.length === 0 ? (
          <EmptyState text="Kode HTTP tidak ditemukan." />
        ) : (
          list.map((s) => (
            <div key={s.code} className="card-soft" style={{ padding: 11 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Chip tone={statusGroupColor(s.group)}>{s.code}</Chip>
                <span style={{ fontWeight: 800, fontSize: 13.5 }}>{s.title}</span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text)', marginTop: 5 }}>{s.meaning}</div>
              <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 3 }}>Solusi: {s.fixTip}</div>
            </div>
          ))
        )}
      </div>
    </SectionCard>
  );
}
