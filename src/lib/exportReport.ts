import type { DeviceSnapshot, SignalInfo, BlockedCall } from '../types';
import type { SpeedHistoryEntry } from './speedHistory';

export function buildDeviceReportMarkdown(s: DeviceSnapshot): string {
  return [
    '# MANDALA Net — Laporan Perangkat',
    `Waktu: ${new Date().toLocaleString('id-ID')}`,
    '',
    '## Identitas Perangkat',
    `- Brand / Model: ${s.brand} ${s.model}`,
    `- Manufacturer: ${s.manufacturer}`,
    `- Hardware / Board: ${s.hardware} / ${s.board}`,
    `- Resolusi / Refresh: ${s.screenResolution || '-'} @ ${s.refreshRate || '-'}`,
    '',
    '## SoC & Memori',
    `- Processor: ${s.cpuModel} (${s.cpuCores} Cores)`,
    `- Architecture: ${s.cpuArchitecture || '-'}`,
    `- Process / Governor: ${s.cpuProcess || '-'} / ${s.cpuGovernor || '-'}`,
    `- GPU: ${s.gpuVendor} ${s.gpuRenderer}`,
    `- RAM: ${s.usedRam} / ${s.totalRam} (Tersedia: ${s.availRam})`,
    `- Storage: ${s.usedStorage} / ${s.totalStorage} (Tersedia: ${s.availStorage})`,
    '',
    '## Sistem Operasi',
    `- Android: ${s.androidVersion} (API ${s.sdkInt})`,
    `- Security Patch: ${s.securityPatch}`,
    `- Build ID: ${s.buildId}`,
    `- Kernel: ${s.kernelVersion || '-'}`,
    `- SELinux / Root: ${s.selinux || '-'} / ${s.isRooted ? 'Rooted' : 'Non-Root'}`,
    `- Uptime: ${s.uptime}`,
    '',
    '## Baterai & Thermal',
    `- Level: ${s.battery.level}% (${s.battery.status})`,
    `- Kesehatan: ${s.battery.health} | Suhu: ${s.battery.temperature.toFixed(1)} °C | Tegangan: ${s.battery.voltage} mV`,
    ...s.thermalZones.map((z) => `- ${z.name}: ${z.temp.toFixed(1)} °C`),
  ].join('\n');
}

export function buildSignalSnapshotText(s: SignalInfo): string {
  return [
    `[MANDALA Net Signal Snapshot] ${new Date().toLocaleString('id-ID')}`,
    `Carrier: ${s.carrierName} (${s.networkType})`,
    `Active Signal: ${s.dbm} dBm | ASU: ${s.asu} | Quality: ${s.qualityPercent}% (${s.levelDescription})`,
    `SIM 1: ${s.sim1Carrier} | ${s.sim1Dbm} dBm | ${s.sim1Band} | CID: ${s.sim1Cid} | PCI: ${s.sim1Pci} | eNB: ${s.sim1Enb}`,
    s.isDualSim ? `SIM 2: ${s.sim2Carrier} | ${s.sim2Dbm} dBm | ${s.sim2Band} | CID: ${s.sim2Cid}` : '',
    `Wi-Fi: ${s.isWifiConnected ? `${s.wifiSsid} (${s.wifiDbm} dBm, CH ${s.wifiChannel}, ${s.wifiLinkSpeed} Mbps, IP ${s.wifiIp})` : 'Disconnected'}`,
  ].filter(Boolean).join('\n');
}

export function toCsv(headers: string[], rows: Array<Array<string | number | boolean | null | undefined>>): string {
  const esc = (v: unknown) => {
    const str = String(v ?? '');
    if (/[",\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
    return str;
  };
  return [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
}

export function speedHistoryToCsv(items: SpeedHistoryEntry[]): string {
  return toCsv(
    ['timestamp', 'server', 'download_mbps', 'upload_mbps', 'ping_ms', 'jitter_ms', 'packet_loss', 'loaded_ping_ms'],
    items.map((x) => [
      new Date(x.ts).toISOString(),
      x.serverName || '',
      x.downloadMbps.toFixed(2),
      x.uploadMbps.toFixed(2),
      x.pingMs.toFixed(1),
      x.jitterMs.toFixed(1),
      x.packetLoss.toFixed(1),
      typeof x.loadedPingMs === 'number' ? x.loadedPingMs.toFixed(1) : '',
    ])
  );
}

export function blockedCallsToCsv(items: BlockedCall[]): string {
  return toCsv(
    ['timestamp', 'phone_number', 'action'],
    items.map((c) => [new Date(c.timestamp).toISOString(), c.phoneNumber, c.rxtype])
  );
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
