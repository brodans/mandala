import { History, PhoneOff, ScrollText, Shield, Trash2 } from 'lucide-react';
import { SectionCard, PageHeader, Chip } from '../components/ui';
import { useLogs, type LogsSubTab } from '../hooks/useLogs';
import SpeedHistoryList from '../components/SpeedHistoryList';
import CallLogList from '../components/CallLogList';
import FirewallRulesSummary from '../components/FirewallRulesSummary';
import AppLogList from '../components/AppLogList';

const tabs: { id: LogsSubTab; label: string; icon: React.ReactNode }[] = [
  { id: 'speed', label: 'Speed', icon: <History size={14} /> },
  { id: 'calls', label: 'Calls', icon: <PhoneOff size={14} /> },
  { id: 'firewall', label: 'Firewall', icon: <Shield size={14} /> },
  { id: 'apps', label: 'App Log', icon: <ScrollText size={14} /> },
];

export default function LogsTab() {
  const { tab, setTab, speed, calls, appLogs, clearCurrent, blockedWifi, blockedCell, stats } = useLogs();

  const count = tab === 'speed' ? speed.length : tab === 'calls' ? calls.length : tab === 'apps' ? appLogs.length : Object.keys(stats).length;

  return (
    <div className="fade-in" style={{ display: 'grid', gap: 16 }}>
      <PageHeader
        icon={<ScrollText size={20} />}
        title="Logs & Riwayat"
        subtitle="Pantau riwayat speed test, panggilan diblokir, log aplikasi, dan statistik firewall dalam satu tempat."
        right={<Chip tone="var(--accent)">{count} item</Chip>}
      />

      <SectionCard
        title="Filter Data"
        icon={<History size={16} color="var(--accent)" />}
        right={
          <button className="btn-ghost" onClick={clearCurrent} style={{ padding: '7px 10px', display:'inline-flex', alignItems:'center', gap: 6, color: 'var(--bad)' }}><Trash2 size={14} /> Hapus</button>
        }
      >
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {tabs.map((t) => (
            <button key={t.id} className={`pill-tab ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}>
              {t.icon} {t.label}
            </button>
          ))}
        </div>
      </SectionCard>

      {tab === 'speed' && <SpeedHistoryList items={speed} />}
      {tab === 'calls' && <CallLogList items={calls} />}
      {tab === 'firewall' && <FirewallRulesSummary blockedWifi={blockedWifi} blockedCell={blockedCell} stats={stats} />}
      {tab === 'apps' && <AppLogList items={appLogs} />}
    </div>
  );
}
