export interface GlossaryTerm {
  term: string;
  category: 'Seluler & RF' | 'Wi-Fi' | 'IP & Routing' | 'Keamanan & VPN' | 'Kecepatan & Latensi';
  short: string;
  detail: string;
}

export const NETWORK_GLOSSARY: GlossaryTerm[] = [
  {
    term: 'dBm (Decibel-milliwatts)',
    category: 'Seluler & RF',
    short: 'Satuan logaritmik kekuatan daya sinyal radio relatif terhadap 1 mW.',
    detail: 'Nilai negatif: semakin mendekati 0 berarti sinyal semakin kuat. Misalnya -70 dBm jauh lebih kuat daripada -100 dBm (selisih 30 dB = 1000x lebih kuat).',
  },
  {
    term: 'RSRP (Reference Signal Received Power)',
    category: 'Seluler & RF',
    short: 'Daya rata-rata sinyal referensi LTE/5G dari satu cell tower.',
    detail: 'Metrik utama untuk mengukur kekuatan sinyal 4G/5G secara akurat. Nilai ideal: ≥ -80 dBm (sangat baik), -80 s/d -95 dBm (baik), < -110 dBm (sangat lemah).',
  },
  {
    term: 'RSRQ (Reference Signal Received Quality)',
    category: 'Seluler & RF',
    short: 'Kualitas sinyal referensi LTE/5G yang memperhitungkan interferensi & beban.',
    detail: 'Berkisar antara -3 dB hingga -20 dB. Nilai ≥ -10 dB menandakan kanal bersih dan tidak padat; di bawah -15 dB biasanya menandakan kongesti menara.',
  },
  {
    term: 'SINR / SNR',
    category: 'Seluler & RF',
    short: 'Perbandingan antara daya sinyal berguna terhadap noise + interferensi.',
    detail: 'Semakin tinggi semakin baik. SINR > 20 dB memungkinkan modulasi 256-QAM untuk kecepatan maksimum. SINR < 0 dB membuat koneksi mudah putus.',
  },
  {
    term: 'RSSI (Received Signal Strength Indicator)',
    category: 'Wi-Fi',
    short: 'Total daya sinyal RF yang diterima termasuk noise dari lingkungan sekitar.',
    detail: 'Pada Wi-Fi, -30 s/d -50 dBm sangat baik, -60 dBm ideal untuk streaming/gaming, dan di bawah -80 dBm biasanya tidak stabil.',
  },
  {
    term: 'ASU (Arbitrary Strength Unit)',
    category: 'Seluler & RF',
    short: 'Angka bulat konversi dari dBm agar mudah ditampilkan sistem Android.',
    detail: 'Pada LTE berlaku rumus ASU = RSRP + 140 (rentang 0–97). Semakin tinggi ASU, semakin kuat sinyal yang diterima perangkat.',
  },
  {
    term: 'PCI (Physical Cell ID)',
    category: 'Seluler & RF',
    short: 'Identitas fisik sektor sel LTE (0–503) atau 5G NR (0–1007).',
    detail: 'Digunakan perangkat untuk membedakan sinyal dari sektor antena yang bertetangga di frekuensi yang sama.',
  },
  {
    term: 'eNodeB / gNB',
    category: 'Seluler & RF',
    short: 'Base station 4G LTE (eNodeB) atau 5G NR (gNB).',
    detail: 'Pada LTE, Cell Identity 28-bit (ECI) = (eNodeB ID × 256) + Sector ID. Satu tower fisik biasanya memiliki 3 sektor (atau lebih).',
  },
  {
    term: 'LAC / TAC',
    category: 'Seluler & RF',
    short: 'Location Area Code (2G/3G) / Tracking Area Code (4G/5G).',
    detail: 'Mengelompokkan sejumlah BTS dalam satu area untuk efisiensi proses paging saat ada panggilan/data masuk.',
  },
  {
    term: 'EARFCN / NR-ARFCN',
    category: 'Seluler & RF',
    short: 'Nomor kanal frekuensi radio absolut untuk LTE & 5G NR.',
    detail: 'Nilai unik yang secara matematis merepresentasikan frekuensi uplink/downlink dan band operasi tertentu.',
  },
  {
    term: 'Carrier Aggregation (CA / 4G+)',
    category: 'Seluler & RF',
    short: 'Menggabungkan dua atau lebih band frekuensi sekaligus untuk kecepatan lebih tinggi.',
    detail: 'Contoh: B3 (1800 MHz) + B40 (2300 MHz) menghasilkan bandwidth lebih lebar dan throughput jauh lebih kencang.',
  },
  {
    term: 'VoLTE / VoWiFi',
    category: 'Seluler & RF',
    short: 'Panggilan suara HD melalui jaringan 4G LTE atau Wi-Fi.',
    detail: 'Menjaga koneksi data tetap di 4G/5G saat menelepon (tidak turun ke 3G/2G) dan mempercepat waktu sambung panggilan.',
  },
  {
    term: 'MCC & MNC',
    category: 'Seluler & RF',
    short: 'Mobile Country Code & Mobile Network Code.',
    detail: 'Kombinasi unik untuk mengidentifikasi negara dan operator seluler. Indonesia memiliki MCC 510 (contoh: 510-10 = Telkomsel).',
  },
  {
    term: 'BSSID vs SSID',
    category: 'Wi-Fi',
    short: 'SSID adalah nama jaringan Wi-Fi; BSSID adalah alamat MAC fisik Access Point.',
    detail: 'Satu jaringan kantor dengan nama SSID sama dapat memiliki banyak BSSID berbeda pada tiap titik Access Point.',
  },
  {
    term: 'DFS (Dynamic Frequency Selection)',
    category: 'Wi-Fi',
    short: 'Mekanisme kanal 5 GHz yang wajib mengalah jika mendeteksi radar cuaca/penerbangan.',
    detail: 'Channel 52–140 pada 5 GHz bersifat DFS. Jika router tiba-tiba memutus Wi-Fi sesaat, pertimbangkan kanal non-DFS (36–48 atau 149–161).',
  },
  {
    term: 'Non-Overlapping Channels (2.4 GHz)',
    category: 'Wi-Fi',
    short: 'Channel 1, 6, dan 11 yang tidak saling bertumpuk di pita 2.4 GHz.',
    detail: 'Menggunakan channel di luar 1/6/11 (misal channel 3 atau 8) menyebabkan interferensi co-channel dengan dua channel sekaligus.',
  },
  {
    term: 'WPA3 vs WPA2',
    category: 'Wi-Fi',
    short: 'Generasi enkripsi keamanan jaringan nirkabel Wi-Fi.',
    detail: 'WPA3 menggunakan autentikasi SAE yang tahan serangan brute-force offline dan menyediakan enkripsi lebih kuat daripada WPA2.',
  },
  {
    term: 'CIDR (Classless Inter-Domain Routing)',
    category: 'IP & Routing',
    short: 'Notasi subnetting modern seperti 192.168.1.0/24.',
    detail: 'Angka setelah garis miring menunjukkan jumlah bit network prefix. Semakin besar angka CIDR, semakin kecil jumlah host di subnet tersebut.',
  },
  {
    term: 'CGNAT (RFC 6598)',
    category: 'IP & Routing',
    short: 'Carrier-Grade NAT yang berbagi satu IP publik ke banyak pelanggan ISP.',
    detail: 'Ditandai rentang IP WAN 100.64.0.0/10. Port forwarding tidak dapat bekerja langsung tanpa IP publik dedicated atau VPN tunnel.',
  },
  {
    term: 'MTU & MSS',
    category: 'IP & Routing',
    short: 'Maximum Transmission Unit & Maximum Segment Size paket jaringan.',
    detail: 'Ethernet standar menggunakan MTU 1500 byte (MSS IPv4 = 1460 byte). Koneksi PPPoE/VPN memerlukan MTU lebih kecil agar tidak terjadi fragmentasi.',
  },
  {
    term: 'DoH / DoT / DoQ',
    category: 'Keamanan & VPN',
    short: 'Protokol DNS terenkripsi: over HTTPS, TLS, dan QUIC.',
    detail: 'Melindungi query domain agar tidak dapat diintip atau dimanipulasi oleh pihak ketiga pada jaringan publik.',
  },
  {
    term: 'Local VPN Firewall',
    category: 'Keamanan & VPN',
    short: 'Teknik Android VpnService tanpa server eksternal untuk memfilter paket per aplikasi.',
    detail: 'MANDALA mengarahkan trafik aplikasi yang diblokir ke interface lokal sehingga langsung ditolak tanpa membebani server pihak ketiga.',
  },
  {
    term: 'Kill Switch',
    category: 'Keamanan & VPN',
    short: 'Pemutus total seluruh lalu lintas internet perangkat secara instan.',
    detail: 'Berguna saat berada di jaringan tidak aman atau saat menghemat baterai/kuota darurat.',
  },
  {
    term: 'Ping (RTT)',
    category: 'Kecepatan & Latensi',
    short: 'Round-Trip Time: waktu tempuh paket bolak-balik menuju server.',
    detail: 'Diukur dalam milidetik (ms). Ping < 30 ms sangat responsif untuk gaming kompetitif; > 150 ms mulai terasa lag.',
  },
  {
    term: 'Jitter',
    category: 'Kecepatan & Latensi',
    short: 'Variasi atau fluktuasi waktu ping dari satu paket ke paket lainnya.',
    detail: 'Jitter tinggi (> 30 ms) menyebabkan suara VoIP patah-patah dan rubber-banding pada game meski ping rata-rata terlihat rendah.',
  },
  {
    term: 'Packet Loss',
    category: 'Kecepatan & Latensi',
    short: 'Persentase paket data yang gagal sampai ke tujuan.',
    detail: 'Nilai ideal adalah 0%. Bahkan 2–5% packet loss sudah sangat mengganggu panggilan video dan permainan daring.',
  },
];

export const GLOSSARY_CATEGORIES = [
  'Semua',
  'Seluler & RF',
  'Wi-Fi',
  'IP & Routing',
  'Keamanan & VPN',
  'Kecepatan & Latensi',
] as const;

export function searchGlossary(query: string, category = 'Semua'): GlossaryTerm[] {
  const q = query.trim().toLowerCase();
  return NETWORK_GLOSSARY.filter((g) => {
    if (category !== 'Semua' && g.category !== category) return false;
    if (!q) return true;
    return (
      g.term.toLowerCase().includes(q) ||
      g.short.toLowerCase().includes(q) ||
      g.detail.toLowerCase().includes(q)
    );
  });
}
