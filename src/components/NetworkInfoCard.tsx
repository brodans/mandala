import { Globe } from 'lucide-react';
import type { SignalInfo } from '../types';
import { SectionCard, Metric, InfoNote } from './ui';
import * as bridge from '../lib/bridge';

export default function NetworkInfoCard({ s }: { s: SignalInfo }) {
  return (
    <SectionCard title="Info Jaringan" icon={<Globe size={16} />}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 12 }}>
        <Metric label="Carrier" value={<span style={{ fontSize: 16 }}>{s.carrierName}</span>} sub={s.isDualSim ? 'Dual SIM' : 'Single SIM'} />
        <Metric label="Tipe Jaringan" value={s.networkType} sub={`Slot aktif: ${s.activeSimSlot + 1}`} />
      </div>
      <InfoNote>
        <b style={{ color: '#dbeafe' }}>Catatan:</b> Pada Android, data sinyal &amp; Wi-Fi detail memerlukan izin Lokasi dan Phone. Jika berjalan di browser/desktop, Mandala menampilkan data yang tersedia dari platform.
      </InfoNote>
      {bridge.isNativeAndroid() && (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 12 }}>
          <button className="btn-ghost" onClick={() => bridge.requestPhonePermission()} style={{ padding: '10px 12px' }}>Izin Phone</button>
          <button className="btn-ghost" onClick={() => bridge.requestLocationPermission()} style={{ padding: '10px 12px' }}>Izin Lokasi</button>
          <button className="btn-ghost" onClick={() => bridge.openAppSettings()} style={{ padding: '10px 12px' }}>Pengaturan App</button>
        </div>
      )}
    </SectionCard>
  );
}
