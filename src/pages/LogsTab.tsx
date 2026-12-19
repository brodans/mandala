import { Download, History, PhoneOff, RefreshCw, ScrollText, Shield, Trash2 } from 'lucide-react';
import { SectionCard } from '../components/ui';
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
      showToast('Riwayat speed test diexport (CSV)', 'success');
    } else if (tab === 'calls') {
      downloadTextFile('mandala-blocked-calls.csv', blockedCallsToCsv(calls), 'text/csv');
      showToast('Log panggilan diblokir diexport (CSV)', 'success');
    } else if (tab === 'firewall') {
      downloadTextFile('mandala-firewall-stats.json', JSON.stringify({ blockedWifi, blockedCell, stats }, null, 2), 'application/json');
      showToast('Statistik firewall diexport (JSON)', 'success');
    } else {
      downloadTextFile('mandala-app-logs.json', JSON.stringify(appLogs, null, 2), 'application/json');
      showToast('Log aplikasi diexport (JSON)', 'success');
    }
  };

  return (
    <div className="fade-in" style={{ display: 'grid', gap: 16 }}>
      <SectionCard
        title="Logs & Riwayat"
        icon={<ScrollText size={16} color="var(--accent)" />}
        right={
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn-ghost" onClick={handleExport} style={{ padding: '7px 10px' }} title="Export data"><Download size={14} /></button>
            <button className="btn-ghost" onClick={refresh} style={{ padding: '7px 10px' }} title="Refresh"><RefreshCw size={14} /></button>
            <button className="btn-ghost" onClick={clearCurrent} style={{ padding: '7px 10px', color: 'var(--bad)' }} title="Hapus"><Trash2 size={14} /></button>
          </div>
        }
      >
        <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
          {tabs.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)} className={`pill-tab ${tab === t.id ? 'active' : ''}`}>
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
