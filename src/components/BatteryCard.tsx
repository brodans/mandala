import { Battery } from 'lucide-react';
import type { DeviceSnapshot } from '../types';
import { SectionCard, Metric } from './ui';
import * as bridge from '../lib/bridge';

export default function BatteryCard({ s }: { s: DeviceSnapshot | null }) {
  return (
    <SectionCard title="Baterai" icon={<Battery size={16} />}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 12 }}>
        <Metric label="Level" value={s?.battery?.level ? `${s.battery.level}%` : '-'} sub={s?.battery?.isCharging ? 'Mengisi daya' : 'Tidak mengisi'} tone={s?.battery?.level ? (s.battery.level > 20 ? '#22c55e' : '#ef4444') : undefined} />
        <Metric label="Status" value={s?.battery?.status || '-'} sub={s?.battery?.health || '-'} />
        <Metric label="Suhu" value={s?.battery?.temperature ? `${s.battery.temperature}°C` : '-'} sub={s?.battery?.temperature && s.battery.temperature > 40 ? 'Panas' : 'Normal'} tone={s?.battery?.temperature && s.battery.temperature > 40 ? '#f59e0b' : '#22c55e'} />
        <Metric label="Voltase / Teknologi" value={s?.battery?.voltage ? `${s.battery.voltage} mV` : '-'} sub={s?.battery?.technology || '-'} />
      </div>
      {!bridge.isNativeAndroid() && <div style={{ marginTop: 12, fontSize: 12, color: '#8ea3c0' }}>Detail baterai lengkap tersedia di Android.</div>}
    </SectionCard>
  );
}
