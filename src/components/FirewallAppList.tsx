import { Lock, RefreshCw, Search, Signal, Wifi } from 'lucide-react';
import { SectionCard, EmptyState, InfoNote } from './ui';
import type { AppInfo } from '../types';

interface Props {
  apps: AppInfo[];
  filtered: AppInfo[];
  query: string;
  setQuery: (v: string) => void;
  loading: boolean;
  onReload: () => void;
  onToggle: (pkg: string, kind: 'wifi' | 'cell') => void;
}

export default function FirewallAppList({ filtered, query, setQuery, loading, onReload, onToggle }: Props) {
  return (
    <SectionCard title="Aturan Per Aplikasi" icon={<Lock size={16} />} right={<button className="btn-ghost" onClick={onReload} style={{ padding: '8px 10px' }}><RefreshCw size={14} className={loading ? 'spin' : ''} /></button>}>
      <div style={{ display: 'flex', gap: 10, marginBottom: 12, alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: 1 }}>
          <Search size={15} color="#7f93b2" style={{ position: 'absolute', left: 12, top: 12 }} />
          <input className="input" placeholder="Cari aplikasi / package..." value={query} onChange={(e) => setQuery(e.target.value)} style={{ paddingLeft: 36 }} />
        </div>
      </div>
      <div style={{ display: 'grid', gap: 8, maxHeight: 520, overflow: 'auto', paddingRight: 4 }}>
        {filtered.length === 0 ? (
          <EmptyState text={loading ? 'Memuat aplikasi...' : 'Tidak ada aplikasi cocok.'} />
        ) : filtered.map((app) => (
          <div key={app.packageName} className="card-soft" style={{ padding: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontWeight: 700, fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{app.name}</div>
              <div style={{ fontSize: 11, color: '#7f93b2', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: 2 }}>{app.packageName}</div>
              {app.isSystem && <span className="chip" style={{ marginTop: 6 }}>Sistem</span>}
            </div>
            <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
              <button onClick={() => onToggle(app.packageName, 'wifi')} className="chip" style={{ padding: '8px 10px', cursor: 'pointer', color: app.isBlockedWifi ? '#fca5a5' : '#86efac', borderColor: app.isBlockedWifi ? '#7f1d1d' : '#14532d', background: app.isBlockedWifi ? '#2a0f12' : '#0f2418' }}>
                <Wifi size={12} /> {app.isBlockedWifi ? 'Wi-Fi Blok' : 'Wi-Fi OK'}
              </button>
              <button onClick={() => onToggle(app.packageName, 'cell')} className="chip" style={{ padding: '8px 10px', cursor: 'pointer', color: app.isBlockedCellular ? '#fca5a5' : '#86efac', borderColor: app.isBlockedCellular ? '#7f1d1d' : '#14532d', background: app.isBlockedCellular ? '#2a0f12' : '#0f2418' }}>
                <Signal size={12} /> {app.isBlockedCellular ? 'Seluler Blok' : 'Seluler OK'}
              </button>
            </div>
          </div>
        ))}
      </div>
      <InfoNote>
        Aturan disimpan lokal. Pada Android, VPN lokal akan menerapkan pemblokiran sesuai toggle Wi-Fi/Seluler untuk tiap aplikasi.
      </InfoNote>
    </SectionCard>
  );
}
