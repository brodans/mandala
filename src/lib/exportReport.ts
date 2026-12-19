import type { DeviceSnapshot, SignalInfo } from '../types';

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

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
