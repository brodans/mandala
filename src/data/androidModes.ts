export interface AndroidNetworkMode {
  id: number;
  label: string;
  techs: string[];
  description: string;
  recommendedFor: string;
  supportsVoiceFallback: boolean;
}

export const ANDROID_NETWORK_MODES: AndroidNetworkMode[] = [
  { id: 0, label: 'WCDMA preferred', techs: ['3G', '2G'], description: 'Prioritaskan 3G WCDMA lalu turun ke 2G GSM bila lemah.', recommendedFor: 'Jaringan legacy 3G', supportsVoiceFallback: true },
  { id: 1, label: 'GSM only', techs: ['2G'], description: 'Hanya jaringan 2G GSM/EDGE. Sangat hemat baterai.', recommendedFor: 'Panggilan & SMS saja', supportsVoiceFallback: true },
  { id: 2, label: 'WCDMA only', techs: ['3G'], description: 'Mengunci hanya di 3G UMTS/HSPA+.', recommendedFor: 'Uji sinyal 3G', supportsVoiceFallback: true },
  { id: 3, label: 'GSM/WCDMA auto (PRL)', techs: ['3G', '2G'], description: 'Otomatis memilih antara 2G dan 3G terbaik.', recommendedFor: 'Area tanpa 4G', supportsVoiceFallback: true },
  { id: 8, label: 'LTE/CDMA/EvDo', techs: ['4G', 'CDMA'], description: 'Mode 4G + CDMA/EvDo legacy.', recommendedFor: 'Operator CDMA lama', supportsVoiceFallback: true },
  { id: 9, label: 'LTE/GSM/WCDMA', techs: ['4G', '3G', '2G'], description: 'Mode default paling kompatibel di Indonesia untuk 4G.', recommendedFor: 'Penggunaan harian 4G', supportsVoiceFallback: true },
  { id: 10, label: 'LTE/CDMA/EvDo/GSM/WCDMA', techs: ['4G', '3G', '2G', 'CDMA'], description: 'Global mode seluruh generasi hingga 4G.', recommendedFor: 'Roaming internasional', supportsVoiceFallback: true },
  { id: 11, label: 'LTE only', techs: ['4G'], description: 'Kunci paksa hanya 4G LTE (tidak turun ke 3G/2G).', recommendedFor: 'Gaming/streaming stabil (butuh VoLTE untuk telepon)', supportsVoiceFallback: false },
  { id: 12, label: 'LTE/WCDMA', techs: ['4G', '3G'], description: 'Menggunakan 4G dan 3G tanpa 2G.', recommendedFor: 'Hindari EDGE lambat', supportsVoiceFallback: true },
  { id: 20, label: 'LTE/GSM/WCDMA/NR (Global)', techs: ['5G', '4G', '3G', '2G'], description: 'Mode otomatis lengkap 2G s/d 5G.', recommendedFor: 'Harian 5G/4G', supportsVoiceFallback: true },
  { id: 22, label: 'LTE/TD-SCDMA/GSM', techs: ['4G', 'TD-SCDMA', '2G'], description: 'Kompatibilitas jaringan Asia Timur + LTE.', recommendedFor: 'Perangkat multi-region', supportsVoiceFallback: true },
  { id: 23, label: 'NR only (5G Only)', techs: ['5G'], description: 'Mengunci murni pada 5G NR Standalone (SA).', recommendedFor: 'Uji coverage 5G SA (bisa no-service jika area NSA)', supportsVoiceFallback: false },
  { id: 24, label: 'NR/LTE', techs: ['5G', '4G'], description: 'Hanya mengizinkan 5G NR dan 4G LTE tanpa 3G/2G.', recommendedFor: 'Stabilitas tinggi (butuh VoLTE)', supportsVoiceFallback: false },
  { id: 25, label: 'NR only (5G - Varian Vendor)', techs: ['5G'], description: 'Varian nilai NR Only pada beberapa ROM Android.', recommendedFor: 'Pengujian 5G NR', supportsVoiceFallback: false },
  { id: 26, label: 'NR/LTE (Varian)', techs: ['5G', '4G'], description: 'Varian NR + LTE pada Android 11+.', recommendedFor: 'Harian 5G NSA + 4G', supportsVoiceFallback: false },
  { id: 27, label: 'NR/LTE/CDMA/EvDo', techs: ['5G', '4G', 'CDMA'], description: 'Kombinasi 5G/4G dengan fallback CDMA.', recommendedFor: 'Amerika Utara', supportsVoiceFallback: true },
  { id: 28, label: 'NR/LTE/GSM/WCDMA', techs: ['5G', '4G', '3G', '2G'], description: 'Rekomendasi terbaik untuk perangkat 5G di Indonesia.', recommendedFor: 'Penggunaan harian 5G/4G', supportsVoiceFallback: true },
  { id: 29, label: 'NR/LTE/CDMA/EvDo/GSM/WCDMA', techs: ['5G', '4G', '3G', '2G', 'CDMA'], description: 'Mode global penuh untuk perangkat 5G.', recommendedFor: 'Travel/roaming global', supportsVoiceFallback: true },
  { id: 33, label: 'NR/LTE/TD-SCDMA/WCDMA', techs: ['5G', '4G', '3G'], description: 'Mode Asia tanpa 2G GSM.', recommendedFor: 'Jaringan modern 5G/4G/3G', supportsVoiceFallback: true },
];

export function findNetworkModeById(id: number): AndroidNetworkMode | null {
  return ANDROID_NETWORK_MODES.find((m) => m.id === id) || null;
}

export const VOLTE_CHECKLIST = [
  { step: '1. Cek dukungan kartu SIM', detail: 'Pastikan kartu SIM sudah 4G/uSIM dan layanan VoLTE aktif di aplikasi operator.' },
  { step: '2. Aktifkan sakelar VoLTE', detail: 'Buka Pengaturan > Jaringan Seluler > SIM > aktifkan Panggilan VoLTE / 4G.' },
  { step: '3. Uji sebelum Lock LTE Only', detail: 'Lakukan panggilan uji; jika ikon tetap 4G/LTE selama bicara, VoLTE sudah berjalan.' },
  { step: '4. Gunakan NR/LTE atau LTE only', detail: 'Setelah VoLTE aktif, penguncian LTE Only tetap dapat menerima panggilan dan SMS dengan normal.' },
];
