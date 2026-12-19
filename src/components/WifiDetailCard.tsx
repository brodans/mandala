import { Router } from 'lucide-react';
import type { SignalInfo } from '../types';
import { dbmLevel, wifiChannel } from '../lib/format';
import { SectionCard, Metric, Chip } from './ui';

export default function WifiDetailCard({ s }: { s: SignalInfo }) {
  return (
    <SectionCard title="Detail Wi-Fi" icon={<Router size={16} />} right={<Chip tone={s.isWifiConnected ? '#22c55e' : '#94a3b8'}>{s.isWifiConnected ? 'Tersambung' : 'Terputus'}</Chip>}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 12 }}>
        <Metric label="SSID" value={s.wifiSsid || '-'} sub="Nama jaringan" />
        <Metric label="BSSID" value={<span style={{ fontSize: 14, wordBreak: 'break-all' }}>{s.wifiBssid || '-'}</span>} sub="MAC Access Point" />
        <Metric label="RSSI" value={`${s.wifiDbm} dBm`} sub={dbmLevel(s.wifiDbm).label} tone={dbmLevel(s.wifiDbm).color} />
        <Metric label="Link Speed" value={s.wifiLinkSpeed ? `${s.wifiLinkSpeed} Mbps` : '-'} sub="Kecepatan link" />
        <Metric label="Frekuensi" value={s.wifiFrequency ? `${s.wifiFrequency} MHz` : '-'} sub={s.wifiFrequency ? (s.wifiFrequency > 4000 ? '5 GHz band' : '2.4 GHz band') : '-'} />
        <Metric label="Channel" value={s.wifiChannel || wifiChannel(s.wifiFrequency) || '-'} sub="Kanal Wi-Fi" />
        <Metric label="IP Address" value={<span style={{ fontSize: 16 }}>{s.wifiIp || '-'}</span>} sub="IPv4 lokal" />
        <Metric label="MAC Device" value={<span style={{ fontSize: 13, wordBreak: 'break-all' }}>{s.wifiMac || '-'}</span>} sub="Alamat perangkat" />
      </div>
    </SectionCard>
  );
}
