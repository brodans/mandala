import { Shield } from 'lucide-react';
import { SectionCard } from './ui';

interface Props {
  blockedWifi: string[];
  blockedCell: string[];
  stats: Record<string, number>;
}

export default function FirewallRulesSummary({ blockedWifi, blockedCell, stats }: Props) {
  const entries = Object.entries(stats).slice(0, 30);
  return (
    <SectionCard title="Ringkasan Firewall" icon={<Shield size={16} />}>
      <div style={{ display: 'grid', gap: 12 }}>
        <div className="card-soft" style={{ padding: 14 }}>
          <div style={{ fontWeight: 800, marginBottom: 8 }}>Aturan Aktif</div>
          <div style={{ color: 'var(--muted)', fontSize: 13, lineHeight: 1.8 }}>
            Wi-Fi diblokir: <b style={{ color: 'var(--text)' }}>{blockedWifi.length}</b> aplikasi<br />
            Seluler diblokir: <b style={{ color: 'var(--text)' }}>{blockedCell.length}</b> aplikasi
          </div>
        </div>
        <div className="card-soft" style={{ padding: 14 }}>
          <div style={{ fontWeight: 800, marginBottom: 8 }}>Paket Terblokir (stat lokal)</div>
          {entries.length === 0 ? (
            <div style={{ color: 'var(--muted)', fontSize: 13 }}>Belum ada statistik tersimpan.</div>
          ) : (
            <div style={{ display: 'grid', gap: 8 }}>
              {entries.map(([k, v]) => (
                <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 12 }}>
                  <span style={{ color: 'var(--muted)', wordBreak: 'break-all' }}>{k}</span>
                  <span style={{ color: 'var(--text)', fontWeight: 700 }}>{String(v)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </SectionCard>
  );
}
