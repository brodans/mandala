import { Download, Sparkles, Upload } from 'lucide-react';
import type { AppInfo } from '../types';
import { FIREWALL_PROFILES, applyFirewallProfile, exportFirewallRulesJson, parseFirewallRulesJson } from '../lib/firewallProfiles';
import { downloadTextFile } from '../lib/exportReport';
import { showToast } from '../lib/toast';
import { SectionCard } from './ui';

interface Props {
  apps: AppInfo[];
  onApplyApps: (next: AppInfo[]) => void;
}

export default function FirewallProfilesBar({ apps, onApplyApps }: Props) {
  const handleExport = () => {
    downloadTextFile('mandala-firewall-rules.json', exportFirewallRulesJson(apps), 'application/json');
    showToast('Aturan firewall diexport', 'success');
  };

  const handleImport = () => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'application/json';
    inp.onchange = async () => {
      const f = inp.files?.[0];
      if (!f) return;
      try {
        const { wifi, cell } = parseFirewallRulesJson(await f.text());
        const wifiSet = new Set(wifi);
        const cellSet = new Set(cell);
        onApplyApps(
          apps.map((a) => ({
            ...a,
            isBlockedWifi: wifiSet.has(a.packageName),
            isBlockedCellular: cellSet.has(a.packageName),
          }))
        );
        showToast(`Import aturan selesai (${wifi.length} Wi-Fi, ${cell.length} Seluler)`, 'success');
      } catch {
        showToast('Gagal membaca file JSON aturan', 'error');
      }
    };
    inp.click();
  };

  return (
    <SectionCard
      title="Profil Aturan Cepat & Backup"
      icon={<Sparkles size={16} color="var(--accent)" />}
      right={
        <div style={{ display: 'flex', gap: 6 }}>
          <button className="btn-ghost" onClick={handleExport} style={{ padding: '6px 9px' }} title="Export aturan"><Download size={13} /></button>
          <button className="btn-ghost" onClick={handleImport} style={{ padding: '6px 9px' }} title="Import aturan"><Upload size={13} /></button>
        </div>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: 8 }}>
        {FIREWALL_PROFILES.map((profile) => (
          <button
            key={profile.id}
            className="card-soft"
            onClick={() => {
              onApplyApps(applyFirewallProfile(apps, profile));
              showToast(`Profil "${profile.name}" diterapkan`, 'success');
            }}
            style={{ padding: 11, textAlign: 'left', transition: 'border-color 0.15s ease' }}
          >
            <div style={{ fontWeight: 800, fontSize: 12.5, color: 'var(--text)' }}>{profile.name}</div>
            <div style={{ fontSize: 10.5, color: 'var(--muted2)', marginTop: 3, lineHeight: 1.4 }}>{profile.description}</div>
          </button>
        ))}
      </div>
    </SectionCard>
  );
}
