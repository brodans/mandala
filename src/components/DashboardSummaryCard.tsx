import { Activity } from 'lucide-react';
import { SectionCard, Metric } from './ui';
import { getDashboardSummary } from '../lib/summary';

export default function DashboardSummaryCard() {
  const s = getDashboardSummary();
  return (
    <SectionCard title="Ringkasan Aplikasi" icon={<Activity size={16} />}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 12 }}>
        <Metric label="Firewall" value={s.firewallEnabled ? 'Aktif' : 'Nonaktif'} sub={s.killSwitch ? 'Kill switch ON' : 'Kill switch OFF'} tone={s.firewallEnabled ? '#22c55e' : '#94a3b8'} />
        <Metric label="Aturan Blokir" value={`${s.blockedWifiCount + s.blockedCellCount}`} sub={`Wi-Fi ${s.blockedWifiCount} · Seluler ${s.blockedCellCount}`} />
        <Metric label="Riwayat Speed" value={s.speedCount} sub={s.latestSpeed ? `Terakhir ↓${s.latestSpeed.downloadMbps.toFixed(1)} Mbps` : 'Belum ada tes'} />
        <Metric label="Call Diblokir" value={s.blockedCallsCount} sub={s.lastBlockedCall ? new Date(s.lastBlockedCall.timestamp).toLocaleString('id-ID') : 'Belum ada log'} />
      </div>
    </SectionCard>
  );
}
