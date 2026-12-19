export interface SecurityCheckItem {
  id: string;
  title: string;
  category: 'Jaringan' | 'Perangkat' | 'Privasi' | 'Firewall';
  weight: number;
  recommendation: string;
}

export const SECURITY_CHECKLIST: SecurityCheckItem[] = [
  { id: 'sec-dns', title: 'Aktifkan Private DNS (DoT/DoH)', category: 'Jaringan', weight: 15, recommendation: 'Gunakan dns.quad9.net, 1dot1dot1dot1.cloudflare-dns.com, atau dns.adguard-dns.com di Pengaturan Android.' },
  { id: 'sec-wpa3', title: 'Gunakan enkripsi Wi-Fi WPA2/WPA3', category: 'Jaringan', weight: 15, recommendation: 'Hindari jaringan Open publik tanpa VPN dan nonaktifkan WPS di router.' },
  { id: 'sec-random-mac', title: 'Aktifkan Randomized MAC di Wi-Fi publik', category: 'Privasi', weight: 10, recommendation: 'Mencegah pelacakan perangkat lintas lokasi Access Point.' },
  { id: 'sec-fw-on', title: 'Aktifkan Firewall Lokal untuk aplikasi boros/mencurigakan', category: 'Firewall', weight: 15, recommendation: 'Blokir akses internet aplikasi offline seperti kalkulator, galeri, atau game offline.' },
  { id: 'sec-patch', title: 'Security Patch Android terbaru (< 6 bulan)', category: 'Perangkat', weight: 15, recommendation: 'Periksa pembaruan keamanan di Pengaturan > Keamanan & Privasi.' },
  { id: 'sec-callscreen', title: 'Aktifkan Call Screening untuk nomor privat/spam', category: 'Privasi', weight: 10, recommendation: 'Gunakan tab Call untuk menolak panggilan nomor tidak dikenal secara senyap.' },
  { id: 'sec-adb', title: 'Matikan Wireless Debugging / ADB bila tidak dipakai', category: 'Perangkat', weight: 10, recommendation: 'Port 5555 terbuka di jaringan lokal dapat disalahgunakan oleh perangkat lain.' },
  { id: 'sec-auto-wifi', title: 'Matikan Auto-Connect ke Wi-Fi terbuka', category: 'Jaringan', weight: 10, recommendation: 'Mencegah perangkat terhubung otomatis ke Evil Twin / Rogue AP.' },
];
