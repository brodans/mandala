export interface HttpStatusEntry {
  code: number;
  title: string;
  group: '1xx' | '2xx' | '3xx' | '4xx' | '5xx';
  meaning: string;
  fixTip: string;
}

export const HTTP_STATUS_CODES: HttpStatusEntry[] = [
  { code: 100, title: 'Continue', group: '1xx', meaning: 'Header diterima, klien dapat lanjut mengirim body.', fixTip: 'Normal pada upload besar.' },
  { code: 101, title: 'Switching Protocols', group: '1xx', meaning: 'Server beralih protokol (misal ke WebSocket).', fixTip: 'Normal untuk koneksi real-time.' },
  { code: 200, title: 'OK', group: '2xx', meaning: 'Permintaan berhasil diproses.', fixTip: 'Tidak ada tindakan diperlukan.' },
  { code: 201, title: 'Created', group: '2xx', meaning: 'Resource baru berhasil dibuat.', fixTip: 'Normal untuk POST/PUT.' },
  { code: 204, title: 'No Content', group: '2xx', meaning: 'Berhasil namun tanpa isi respons (mis. generate_204).', fixTip: 'Ideal untuk uji konektivitas internet.' },
  { code: 206, title: 'Partial Content', group: '2xx', meaning: 'Sebagian konten dikirim (Range request).', fixTip: 'Normal untuk streaming & resume download.' },
  { code: 301, title: 'Moved Permanently', group: '3xx', meaning: 'URL telah dipindah permanen.', fixTip: 'Perbarui bookmark/endpoint ke header Location.' },
  { code: 302, title: 'Found (Temp Redirect)', group: '3xx', meaning: 'Pengalihan sementara.', fixTip: 'Sering terjadi pada captive portal Wi-Fi publik.' },
  { code: 304, title: 'Not Modified', group: '3xx', meaning: 'Data lokal/cache masih terbaru.', fixTip: 'Menghemat bandwidth.' },
  { code: 307, title: 'Temporary Redirect', group: '3xx', meaning: 'Redirect sementara dengan metode HTTP tetap.', fixTip: 'Periksa URL tujuan.' },
  { code: 308, title: 'Permanent Redirect', group: '3xx', meaning: 'Redirect permanen dengan metode HTTP tetap.', fixTip: 'Gunakan URL baru.' },
  { code: 400, title: 'Bad Request', group: '4xx', meaning: 'Format permintaan tidak valid.', fixTip: 'Cek URL, parameter, atau header.' },
  { code: 401, title: 'Unauthorized', group: '4xx', meaning: 'Autentikasi diperlukan atau token tidak valid.', fixTip: 'Periksa API key/login.' },
  { code: 403, title: 'Forbidden', group: '4xx', meaning: 'Akses ditolak server (bisa WAF/Geo-block).', fixTip: 'Cek IP, user-agent, atau firewall.' },
  { code: 404, title: 'Not Found', group: '4xx', meaning: 'Halaman atau endpoint tidak ditemukan.', fixTip: 'Periksa ejaan path URL.' },
  { code: 405, title: 'Method Not Allowed', group: '4xx', meaning: 'Metode HTTP (GET/POST) tidak didukung.', fixTip: 'Gunakan metode yang sesuai.' },
  { code: 408, title: 'Request Timeout', group: '4xx', meaning: 'Server menutup koneksi karena klien terlalu lambat.', fixTip: 'Cek kualitas sinyal & latensi.' },
  { code: 429, title: 'Too Many Requests', group: '4xx', meaning: 'Terkena rate limit server.', fixTip: 'Kurangi frekuensi request / tunggu beberapa saat.' },
  { code: 500, title: 'Internal Server Error', group: '5xx', meaning: 'Kesalahan internal pada sisi server.', fixTip: 'Bukan masalah jaringan pengguna; coba lagi nanti.' },
  { code: 502, title: 'Bad Gateway', group: '5xx', meaning: 'Proxy/gateway menerima respons buruk dari upstream.', fixTip: 'Server backend mungkin restart atau sibuk.' },
  { code: 503, title: 'Service Unavailable', group: '5xx', meaning: 'Server sedang maintenance atau overload.', fixTip: 'Tunggu beberapa menit lalu ulangi.' },
  { code: 504, title: 'Gateway Timeout', group: '5xx', meaning: 'Gateway terlalu lama menunggu server backend.', fixTip: 'Gangguan di sisi server tujuan atau routing lambat.' },
];

export function statusGroupColor(group: HttpStatusEntry['group']): string {
  switch (group) {
    case '1xx': return 'var(--accent)';
    case '2xx': return 'var(--good)';
    case '3xx': return 'var(--accent2)';
    case '4xx': return 'var(--warn)';
    case '5xx': return 'var(--bad)';
  }
}
