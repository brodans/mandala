import { Download, History, PhoneOff, RefreshCw, ScrollText, Shield, Trash2 } from 'lucide-react';
import { SectionCard, PageHeader, Chip } from '../components/ui';
import { useLogs, type LogsSubTab } from '../hooks/useLogs';
import { blockedCallsToCsv, downloadTextFile, speedHistoryToCsv } from '../lib/exportReport';
import { showToast } from '../lib/toast';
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
  const { tab, setTab, speed, calls, appLogs, refresh, clearCurrent, blockedWifi, blockedCell, stats } = useLogs();

  const handleExport = () => {
    if (tab === 'speed') {
      downloadTextFile('mandala-speed-history.csv', speedHistoryToCsv(speed), 'text/csv');
      showToast('Riwayat speed test diekspor.', 'success');
      return;
    }
    if (tab === 'calls') {
      downloadTextFile('mandala-blocked-calls.csv', blockedCallsToCsv(calls), 'text/csv');
      showToast('Log panggilan diblokir diekspor.', 'success');
      return;
    }
    if (tab === 'apps') {
      const rows = [['Waktu', 'Level', 'Sumber', 'Pesan'].join(',')].concat(
        appLogs.map((l) => [new Date(l.ts).toISOString(), l.level, l.source, JSON.stringify(l.message)].join(',')),
      );
      downloadTextFile('mandala-app-logs.csv', rows.join('\n'), 'text/csv');
      showToast('Log aplikasi diekspor.', 'success');
      return;
    }
    const rows = [['UID', 'BlockedBytes'] as string[]].concat(Object.entries(stats).map(([k, v]) => [k, String(v)]));
    downloadTextFile('mandala-firewall-stats.csv', rows.map(r => r.join(',')).join('\n'), 'text/csv');
    showToast('Statistik firewall diekspor.', 'success');
  };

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
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn-ghost" onClick={handleExport} style={{ padding: '7px 10px', display:'inline-flex', alignItems:'center', gap: 6 }}><Download size={14} /> Export</button>
            <button className="btn-ghost" onClick={refresh} style={{ padding: '7px 10px', display:'inline-flex', alignItems:'center', gap: 6 }}><RefreshCw size={14} /> Refresh</button>
            <button className="btn-ghost" onClick={clearCurrent} style={{ padding: '7px 10px', display:'inline-flex', alignItems:'center', gap: 6, color: 'var(--bad)' }}><Trash2 size={14} /> Hapus</button>
          </div>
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
