import { Download, Share2, ShieldCheck } from 'lucide-react';
import type { DeviceSnapshot } from '../types';
import { buildDeviceReportMarkdown, downloadTextFile } from '../lib/exportReport';
import { shareText } from '../lib/bridge';
import { showToast } from '../lib/toast';
import { Chip, ProgressBar, SectionCard } from './ui';

function parseSizeToGb(s: string): number {
  const m = /^([\d.,]+)\s*(TB|GB|MB|KB|B)/i.exec((s || '').trim());
  if (!m) return 0;
  const val = parseFloat(m[1].replace(',', '.'));
  const unit = m[2].toUpperCase();
  if (unit === 'TB') return val * 1024;
  if (unit === 'GB') return val;
  if (unit === 'MB') return val / 1024;
  if (unit === 'KB') return val / (1024 * 1024);
  return 0;
}

export default function DeviceHealthCard({ snap }: { snap: DeviceSnapshot }) {
  const available = snap.available !== false;
  const ramTotal = parseSizeToGb(snap.totalRam);
  const ramUsed = parseSizeToGb(snap.usedRam);
  const ramPct = ramTotal > 0 ? Math.min(100, Math.round((ramUsed / ramTotal) * 100)) : 0;

  const stTotal = parseSizeToGb(snap.totalStorage);
  const stUsed = parseSizeToGb(snap.usedStorage);
  const stPct = stTotal > 0 ? Math.min(100, Math.round((stUsed / stTotal) * 100)) : 0;

  const battTemp = snap.battery.temperature || 0;
  const battTone = battTemp > 42 ? 'var(--bad)' : battTemp > 36 ? 'var(--warn)' : 'var(--good)';

  const handleExport = () => {
    downloadTextFile(`mandala-device-${snap.model.replace(/\s+/g, '-')}.md`, buildDeviceReportMarkdown(snap), 'text/markdown');
    showToast('Laporan perangkat diexport (.md)', 'success');
  };

  return (
    <SectionCard
      title="Ringkasan Kesehatan Perangkat"
      icon={<ShieldCheck size={16} color="var(--good)" />}
      right={
        <div style={{ display: 'flex', gap: 6 }}>
          <button className="btn-ghost" onClick={handleExport} style={{ padding: '6px 9px', fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Download size={13} /> Export
          </button>
          <button className="btn-ghost" onClick={() => shareText(buildDeviceReportMarkdown(snap))} style={{ padding: '6px 9px' }} title="Bagikan laporan">
            <Share2 size={13} />
          </button>
        </div>
      }
    >
      <div style={{ display: 'grid', gap: 12 }}>
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
            <span>Penggunaan RAM</span>
            <span style={{ color: ramPct > 85 ? 'var(--bad)' : 'var(--accent)' }}>{ramTotal > 0 ? `${ramPct}% (${snap.usedRam} / ${snap.totalRam})` : snap.totalRam}</span>
          </div>
          <ProgressBar value={ramPct} color={ramPct > 85 ? 'var(--bad)' : 'var(--accent)'} />
        </div>
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
            <span>Penyimpanan Internal</span>
            <span style={{ color: stPct > 85 ? 'var(--bad)' : 'var(--good)' }}>{stTotal > 0 ? `${stPct}% (${snap.usedStorage} / ${snap.totalStorage})` : snap.totalStorage}</span>
          </div>
          <ProgressBar value={stPct} color={stPct > 85 ? 'var(--bad)' : 'var(--good)'} />
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <Chip tone={available ? battTone : 'var(--muted)'}>{available ? `Baterai: ${snap.battery.level}% · ${battTemp.toFixed(1)} °C` : 'Baterai: Tidak tersedia'}</Chip>
          <Chip tone={!available ? 'var(--muted)' : snap.isRooted ? 'var(--bad)' : 'var(--good)'}>
            {!available ? 'Status root: Tidak tersedia' : snap.isRooted ? 'Root Terdeteksi' : 'Non-Root'}
          </Chip>
          {snap.selinux && <Chip>SELinux: {snap.selinux}</Chip>}
        </div>
      </div>
    </SectionCard>
  );
}
