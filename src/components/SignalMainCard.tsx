import { Signal } from 'lucide-react';
import type { SignalInfo } from '../types';
import { dbmLevel, dbmToPercent } from '../lib/format';
import { SectionCard, Metric, ProgressBar, Chip } from './ui';

export default function SignalMainCard({ s }: { s: SignalInfo }) {
  const lvl = dbmLevel(s.isWifiConnected ? s.wifiDbm : s.dbm);
  const activeDbm = s.isWifiConnected ? s.wifiDbm : s.dbm;
  const quality = dbmToPercent(activeDbm, s.isWifiConnected);

  return (
    <SectionCard
      title="Status Sinyal Utama"
      icon={<Signal size={16} />}
      right={<Chip tone={lvl.color} style={{ color: lvl.color, borderColor: lvl.color + '55' }}>{lvl.label}</Chip>}
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 12 }}>
        <Metric label={s.isWifiConnected ? 'Wi-Fi RSSI' : 'Cellular dBm'} value={`${activeDbm} dBm`} sub={`Kualitas ${quality}%`} tone={lvl.color} />
        <Metric label="Jaringan" value={s.isWifiConnected ? 'Wi-Fi' : (s.networkType || 'Seluler')} sub={s.carrierName || '-'} />
        <Metric label="Kualitas" value={`${quality}%`} sub={s.levelDescription} />
        <Metric label="ASU" value={s.asu || '-'} sub="Arbitrary Strength Unit" />
      </div>
      <div style={{ marginTop: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#8ea3c0', marginBottom: 6 }}>
          <span>Kekuatan sinyal</span><span style={{ color: lvl.color, fontWeight: 700 }}>{quality}%</span>
        </div>
        <ProgressBar value={quality} color={lvl.color} />
      </div>
    </SectionCard>
  );
}
