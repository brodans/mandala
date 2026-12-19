import { AlertTriangle, Shield, ShieldCheck } from 'lucide-react';
import { SectionCard, Toggle, Chip } from './ui';
import * as bridge from '../lib/bridge';

interface Props {
  enabled: boolean;
  setEnabled: (v: boolean) => void;
  killSwitch: boolean;
  setKillSwitch: (v: boolean) => void;
}

export default function FirewallControlsCard({ enabled, setEnabled, killSwitch, setKillSwitch }: Props) {
  return (
    <SectionCard title="Local Firewall (VPN)" icon={<Shield size={16} />} right={<Chip tone={enabled ? '#22c55e' : '#94a3b8'}>{enabled ? 'AKTIF' : 'NONAKTIF'}</Chip>}>
      <p style={{ marginTop: 0, color: '#9fb4d6', lineHeight: 1.75, fontSize: 14 }}>
        Firewall lokal berbasis VPN untuk memblokir akses internet per aplikasi (Wi-Fi / Seluler) tanpa server pihak ketiga. Mendukung Global Kill Switch.
      </p>

      <div className="card-soft" style={{ padding: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 10 }}>
        <div>
          <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 8 }}>
            {enabled ? <ShieldCheck size={16} color="#22c55e" /> : <Shield size={16} color="#94a3b8" />} Aktifkan Firewall
          </div>
          <div style={{ fontSize: 12, color: '#8ea3c0', marginTop: 4 }}>Menjalankan VPN lokal (tanpa server eksternal) untuk menerapkan aturan blokir.</div>
        </div>
        <Toggle checked={enabled} onChange={setEnabled} label="Aktifkan firewall" />
      </div>

      <div className="card-soft" style={{ padding: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div>
          <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 8, color: killSwitch ? '#fca5a5' : '#e8f0ff' }}>
            <AlertTriangle size={16} color={killSwitch ? '#f87171' : '#f59e0b'} /> Global Kill Switch
          </div>
          <div style={{ fontSize: 12, color: '#8ea3c0', marginTop: 4 }}>Blokir semua lalu lintas aplikasi (kecuali Mandala). Gunakan saat butuh pemblokiran total.</div>
        </div>
        <Toggle checked={killSwitch} onChange={setKillSwitch} label="Kill switch" />
      </div>

      {!bridge.isNativeAndroid() && (
        <div style={{ marginTop: 12, padding: 12, borderRadius: 12, background: '#1a1a0a', border: '1px solid #665500', color: '#fde68a', fontSize: 12, lineHeight: 1.7 }}>
          Mode preview web: aturan disimpan lokal. Pemblokiran VPN nyata berjalan di Android (Tauri build).
        </div>
      )}
    </SectionCard>
  );
}
