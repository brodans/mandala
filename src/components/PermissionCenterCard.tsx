import { Shield, MapPin, Phone, Bell, Settings } from 'lucide-react';
import { SectionCard } from './ui';
import * as bridge from '../lib/bridge';

export default function PermissionCenterCard() {
  const items = [
    { label: 'Izin Phone', desc: 'Akses status telepon/sinyal (Android).', icon: <Phone size={16} />, action: () => bridge.requestPhonePermission() },
    { label: 'Izin Lokasi', desc: 'Dibutuhkan untuk info Wi-Fi/cell detail di Android.', icon: <MapPin size={16} />, action: () => bridge.requestLocationPermission() },
    { label: 'Izin Notifikasi', desc: 'Untuk notifikasi status/hasil (Android 13+).', icon: <Bell size={16} />, action: () => bridge.requestNotificationPermission() },
    { label: 'Pengaturan Aplikasi', desc: 'Buka detail izin aplikasi & battery optimization.', icon: <Settings size={16} />, action: () => bridge.openAppSettings() },
  ];

  return (
    <SectionCard title="Permission Center" icon={<Shield size={16} />}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: 10 }}>
        {items.map((it) => (
          <button key={it.label} className="card-soft" style={{ padding: 14, textAlign: 'left', cursor: 'pointer' }} onClick={it.action}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6, color: 'var(--accent)' }}>{it.icon}<span style={{ fontWeight: 800, color: 'var(--text)' }}>{it.label}</span></div>
            <div style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.6 }}>{it.desc}</div>
          </button>
        ))}
      </div>
      {!bridge.isNativeAndroid() && (
        <div style={{ marginTop: 12, fontSize: 12, color: 'var(--muted)' }}>Beberapa izin hanya berlaku pada build Android.</div>
      )}
    </SectionCard>
  );
}
