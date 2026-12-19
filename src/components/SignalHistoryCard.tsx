import { Activity, Wifi } from 'lucide-react';
import type { SignalInfo } from '../types';
import { SectionCard } from './ui';
import MiniBars from './MiniBars';

export function CellHistoryCard({ s }: { s: SignalInfo }) {
  return (
    <SectionCard title="Riwayat Sinyal Seluler" icon={<Activity size={16} />}>
      <MiniBars values={s.cellHistory} color="#22d3ee" />
      <div style={{ marginTop: 8, fontSize: 12, color: '#8ea3c0' }}>
        Histori dBm (polling 2 detik). Terbaru: {s.cellHistory[s.cellHistory.length - 1] ?? '-'} dBm
      </div>
    </SectionCard>
  );
}

export function WifiHistoryCard({ s }: { s: SignalInfo }) {
  return (
    <SectionCard title="Riwayat Sinyal Wi-Fi" icon={<Wifi size={16} />}>
      <MiniBars values={s.wifiHistory} color="#60a5fa" />
      <div style={{ marginTop: 8, fontSize: 12, color: '#8ea3c0' }}>
        Histori RSSI Wi-Fi. Terbaru: {s.wifiHistory[s.wifiHistory.length - 1] ?? '-'} dBm
      </div>
    </SectionCard>
  );
}
