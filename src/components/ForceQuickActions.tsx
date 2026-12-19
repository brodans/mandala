import { Settings } from 'lucide-react';
import { SectionCard } from './ui';
import * as bridge from '../lib/bridge';

export default function ForceQuickActions() {
  const items = [
    { title: 'Radio Info / Phone Info', desc: 'Menu diagnostik radio bawaan Android.', action: () => bridge.openRadioInfo() },
    { title: 'Network Settings', desc: 'Pengaturan Wi-Fi, seluler, dan jaringan.', action: () => bridge.openNetworkSettings() },
    { title: 'App Settings', desc: 'Izin, notifikasi, baterai, dan detail aplikasi.', action: () => bridge.openAppSettings() },
  ];

  return (
    <SectionCard title="Aksi Cepat Jaringan" icon={<Settings size={16} />}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: 10 }}>
        {items.map((it) => (
          <button key={it.title} className="card-soft" style={{ padding: 14, textAlign: 'left', cursor: 'pointer' }} onClick={it.action}>
            <div style={{ fontWeight: 800, marginBottom: 4 }}>{it.title}</div>
            <div style={{ fontSize: 12, color: '#8ea3c0', lineHeight: 1.6 }}>{it.desc}</div>
          </button>
        ))}
      </div>
    </SectionCard>
  );
}
