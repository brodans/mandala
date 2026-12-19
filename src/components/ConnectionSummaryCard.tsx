import { Wifi } from 'lucide-react';
import type { SignalInfo } from '../types';
import { SectionCard, Metric } from './ui';
import { dbmLevel, dbmToPercent } from '../lib/format';

export default function ConnectionSummaryCard({ s }: { s: SignalInfo }) {
  const activeDbm = s.isWifiConnected ? s.wifiDbm : s.dbm;
  const quality = dbmToPercent(activeDbm, s.isWifiConnected);
  const lvl = dbmLevel(activeDbm);
  return (
    <SectionCard title="Ringkasan Koneksi" icon={<Wifi size={16} />}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 12 }}>
        <Metric label="Tipe" value={s.isWifiConnected ? 'Wi-Fi' : s.networkType} sub={s.carrierName} />
        <Metric label="Kualitas" value={`${quality}%`} sub={lvl.label} tone={lvl.color} />
        <Metric label="Sinyal" value={`${activeDbm} dBm`} sub={s.isWifiConnected ? s.wifiSsid : 'Seluler'} />
        <Metric label="Status" value={s.isWifiConnected ? 'Tersambung' : (s.networkType !== 'Unknown' ? 'Aktif' : 'Tidak diketahui')} sub={`Slot ${s.activeSimSlot + 1}`} tone={s.isWifiConnected ? '#22c55e' : '#94a3b8'} />
      </div>
    </SectionCard>
  );
}
