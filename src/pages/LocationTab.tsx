import { MapPin, Settings2, Smartphone, ShieldCheck } from 'lucide-react';
import LocationMapCard from '../components/LocationMapCard';
import { PageHeader, SectionCard, InfoNote } from '../components/ui';
import { isNativeAndroid, openMockLocationSettingsNative, openAppSettings, requestLocationPermission } from '../lib/bridge';
import { showAlert } from '../lib/uiDialog';

export default function LocationTab() {
  const native = isNativeAndroid();

  const openDeveloperOptions = () => {
    try {
      if (!native) {
        void showAlert('Pengaturan Opsi Pengembang hanya tersedia di Android.', { title: 'Android Only' });
        return;
      }
      // Native bridge opens developer options / app details fallback.
      openMockLocationSettingsNative();
    } catch {
      void showAlert('Gagal membuka Opsi Pengembang. Buka manual: Pengaturan > Opsi Pengembang > Pilih aplikasi lokasi palsu.', { title: 'Gagal' });
    }
  };

  return (
    <div className="fade-in" style={{ display: 'grid', gap: 16, minWidth: 0 }}>
      <PageHeader
        icon={<MapPin size={20} />}
        title="Lokasi Palsu (Mock GPS)"
        subtitle="Menu khusus mock location. Atur rute, simulasi gerak, dan aktifkan sebagai mock location app Android."
        right={
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn-ghost" onClick={openDeveloperOptions} style={{ padding: '8px 10px', display:'inline-flex', alignItems:'center', gap: 6 }}>
              <Settings2 size={14} /> Opsi Pengembang
            </button>
            <button className="btn-ghost" onClick={() => { try { openAppSettings(); } catch {} }} style={{ padding: '8px 10px', display:'inline-flex', alignItems:'center', gap: 6 }}>
              <Smartphone size={14} /> Izin Aplikasi
            </button>
          </div>
        }
      />

      <SectionCard title="Status & Persiapan" icon={<ShieldCheck size={16} color="var(--accent)" />}>
        <div style={{ display: 'grid', gap: 10, fontSize: 13, color: 'var(--muted)', lineHeight: 1.7 }}>
          <div style={{ display:'flex', gap: 8, flexWrap:'wrap' }}>
            <button className="btn-primary" onClick={openDeveloperOptions} style={{ padding: '10px 14px', display:'inline-flex', alignItems:'center', gap: 8 }}>
              <Settings2 size={16} /> Pilih App Mock Location
            </button>
            <button className="btn-ghost" onClick={() => { try { requestLocationPermission(); } catch {} }} style={{ padding: '10px 14px' }}>
              Minta Izin Lokasi
            </button>
          </div>
          <InfoNote>
            Agar mock location bisa dipilih di Android: aktifkan <b>Opsi Pengembang</b>, lalu buka <b>Select mock location app</b> / <b>Pilih aplikasi lokasi palsu</b> dan pilih <b>Mandala Net</b>.
            Jika menu tidak muncul, pastikan Opsi Pengembang sudah aktif (ketuk Build Number 7x).
          </InfoNote>
          {!native && <div style={{ fontSize: 12, color: 'var(--warn)' }}>Mode web: simulasi peta tetap bisa dipakai, tapi mock GPS native Android hanya aktif di APK Android.</div>}
        </div>
      </SectionCard>

      <LocationMapCard />
    </div>
  );
}
