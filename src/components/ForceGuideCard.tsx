import { Info } from 'lucide-react';
import { SectionCard, WarnNote } from './ui';

const steps: Array<[string, string]> = [
  ['1. Buka Radio Info', 'Tekan tombol "Buka Radio Info / Phone Info". Jika satu menu gagal, Mandala mencoba beberapa intent fallback (Samsung/MIUI/Oppo/MTK/dll).'],
  ['2. Pilih SIM', 'Pada perangkat dual SIM, pilih Phone 0 / Phone 1 sesuai kartu yang ingin dikunci.'],
  ['3. Set Preferred Network', 'Pilih "LTE only" untuk mengunci 4G, atau "NR only" untuk 5G (tergantung perangkat).'],
  ['4. Verifikasi', 'Kembali ke aplikasi dan tekan refresh untuk melihat mode yang aktif.'],
];

export default function ForceGuideCard() {
  return (
    <SectionCard title="Panduan Cepat" icon={<Info size={16} />}>
      <div style={{ display: 'grid', gap: 10 }}>
        {steps.map(([t, d]) => (
          <div key={t} className="card-soft" style={{ padding: 14 }}>
            <div style={{ fontWeight: 800, marginBottom: 4, color: '#e8f0ff' }}>{t}</div>
            <div style={{ color: '#9fb4d6', fontSize: 13, lineHeight: 1.7 }}>{d}</div>
          </div>
        ))}
      </div>
      <WarnNote>
        <b>Peringatan:</b> Mengunci ke LTE/NR only dapat menyebabkan tidak ada sinyal jika band tidak tersedia di lokasi Anda. Kembalikan ke "Auto" jika panggilan/SMS bermasalah.
      </WarnNote>
    </SectionCard>
  );
}
