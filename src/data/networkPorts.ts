export interface NetworkPort {
  port: number;
  protocol: 'TCP' | 'UDP' | 'TCP/UDP';
  service: string;
  category: 'Web' | 'Mail' | 'Database' | 'Remote' | 'Network' | 'Security' | 'Gaming' | 'Streaming';
  risk: 'Rendah' | 'Sedang' | 'Tinggi';
  description: string;
}

export const NETWORK_PORTS: NetworkPort[] = [
  { port: 20, protocol: 'TCP', service: 'FTP-DATA', category: 'Remote', risk: 'Tinggi', description: 'Transfer data FTP tanpa enkripsi.' },
  { port: 21, protocol: 'TCP', service: 'FTP', category: 'Remote', risk: 'Tinggi', description: 'Kontrol FTP plaintext. Gunakan SFTP/FTPS.' },
  { port: 22, protocol: 'TCP', service: 'SSH / SFTP', category: 'Remote', risk: 'Sedang', description: 'Akses shell jarak jauh terenkripsi & transfer file aman.' },
  { port: 23, protocol: 'TCP', service: 'Telnet', category: 'Remote', risk: 'Tinggi', description: 'Akses CLI tanpa enkripsi. Rentan penyadapan.' },
  { port: 25, protocol: 'TCP', service: 'SMTP', category: 'Mail', risk: 'Sedang', description: 'Pengiriman email antar server mail.' },
  { port: 53, protocol: 'TCP/UDP', service: 'DNS', category: 'Network', risk: 'Rendah', description: 'Resolusi nama domain ke alamat IP.' },
  { port: 67, protocol: 'UDP', service: 'DHCP Server', category: 'Network', risk: 'Rendah', description: 'Pemberian alamat IP otomatis pada LAN.' },
  { port: 68, protocol: 'UDP', service: 'DHCP Client', category: 'Network', risk: 'Rendah', description: 'Klien penerima konfigurasi IP DHCP.' },
  { port: 69, protocol: 'UDP', service: 'TFTP', category: 'Network', risk: 'Tinggi', description: 'Transfer file sederhana tanpa autentikasi.' },
  { port: 80, protocol: 'TCP', service: 'HTTP', category: 'Web', risk: 'Sedang', description: 'Traffic web tidak terenkripsi.' },
  { port: 110, protocol: 'TCP', service: 'POP3', category: 'Mail', risk: 'Tinggi', description: 'Ambil email plaintext (gunakan 995 POP3S).' },
  { port: 123, protocol: 'UDP', service: 'NTP', category: 'Network', risk: 'Rendah', description: 'Sinkronisasi waktu perangkat via internet.' },
  { port: 143, protocol: 'TCP', service: 'IMAP', category: 'Mail', risk: 'Tinggi', description: 'Akses email plaintext (gunakan 993 IMAPS).' },
  { port: 161, protocol: 'UDP', service: 'SNMP', category: 'Network', risk: 'Tinggi', description: 'Monitoring perangkat jaringan (router/switch).' },
  { port: 389, protocol: 'TCP/UDP', service: 'LDAP', category: 'Security', risk: 'Sedang', description: 'Protokol direktori & autentikasi.' },
  { port: 443, protocol: 'TCP/UDP', service: 'HTTPS / QUIC', category: 'Web', risk: 'Rendah', description: 'Web terenkripsi TLS (HTTP/2 & HTTP/3 QUIC).' },
  { port: 445, protocol: 'TCP', service: 'SMB', category: 'Remote', risk: 'Tinggi', description: 'Berbagi file Windows. Jangan buka ke internet publik.' },
  { port: 465, protocol: 'TCP', service: 'SMTPS', category: 'Mail', risk: 'Rendah', description: 'Pengiriman email terenkripsi SSL/TLS.' },
  { port: 500, protocol: 'UDP', service: 'ISAKMP / IKE', category: 'Security', risk: 'Rendah', description: 'Negosiasi VPN IPsec.' },
  { port: 514, protocol: 'UDP', service: 'Syslog', category: 'Network', risk: 'Sedang', description: 'Pengiriman log sistem terpusat.' },
  { port: 587, protocol: 'TCP', service: 'SMTP Submission', category: 'Mail', risk: 'Rendah', description: 'Port pengiriman email klien modern (STARTTLS).' },
  { port: 636, protocol: 'TCP', service: 'LDAPS', category: 'Security', risk: 'Rendah', description: 'LDAP terenkripsi TLS.' },
  { port: 853, protocol: 'TCP/UDP', service: 'DoT / DoQ', category: 'Security', risk: 'Rendah', description: 'DNS over TLS / DNS over QUIC (Private DNS Android).' },
  { port: 993, protocol: 'TCP', service: 'IMAPS', category: 'Mail', risk: 'Rendah', description: 'IMAP terenkripsi TLS.' },
  { port: 995, protocol: 'TCP', service: 'POP3S', category: 'Mail', risk: 'Rendah', description: 'POP3 terenkripsi TLS.' },
  { port: 1194, protocol: 'TCP/UDP', service: 'OpenVPN', category: 'Security', risk: 'Rendah', description: 'Port default tunnel VPN OpenVPN.' },
  { port: 1433, protocol: 'TCP', service: 'MSSQL', category: 'Database', risk: 'Tinggi', description: 'Microsoft SQL Server database.' },
  { port: 1521, protocol: 'TCP', service: 'Oracle DB', category: 'Database', risk: 'Tinggi', description: 'Oracle database listener.' },
  { port: 1701, protocol: 'UDP', service: 'L2TP', category: 'Security', risk: 'Sedang', description: 'Protokol tunneling L2TP.' },
  { port: 1883, protocol: 'TCP', service: 'MQTT', category: 'Network', risk: 'Sedang', description: 'Protokol IoT ringan (non-TLS).' },
  { port: 1935, protocol: 'TCP', service: 'RTMP', category: 'Streaming', risk: 'Sedang', description: 'Live streaming video ke server (YouTube/Twitch).' },
  { port: 2049, protocol: 'TCP/UDP', service: 'NFS', category: 'Remote', risk: 'Tinggi', description: 'Network File System Linux/Unix.' },
  { port: 3000, protocol: 'TCP', service: 'Dev Web / Node', category: 'Web', risk: 'Sedang', description: 'Port umum server development web.' },
  { port: 3306, protocol: 'TCP', service: 'MySQL / MariaDB', category: 'Database', risk: 'Tinggi', description: 'Database MySQL/MariaDB. Batasi hanya localhost/VPN.' },
  { port: 3389, protocol: 'TCP/UDP', service: 'RDP', category: 'Remote', risk: 'Tinggi', description: 'Remote Desktop Windows. Wajib lindungi di balik VPN.' },
  { port: 3478, protocol: 'TCP/UDP', service: 'STUN / TURN', category: 'Streaming', risk: 'Rendah', description: 'NAT traversal untuk WebRTC, VoIP, WhatsApp Call.' },
  { port: 4500, protocol: 'UDP', service: 'IPsec NAT-T', category: 'Security', risk: 'Rendah', description: 'IPsec VPN melalui jaringan NAT.' },
  { port: 5060, protocol: 'TCP/UDP', service: 'SIP', category: 'Streaming', risk: 'Sedang', description: 'Sinyal panggilan VoIP/telephony.' },
  { port: 5061, protocol: 'TCP', service: 'SIPS', category: 'Streaming', risk: 'Rendah', description: 'Sinyal VoIP terenkripsi TLS.' },
  { port: 5353, protocol: 'UDP', service: 'mDNS', category: 'Network', risk: 'Rendah', description: 'Multicast DNS discovery perangkat lokal (.local).' },
  { port: 5432, protocol: 'TCP', service: 'PostgreSQL', category: 'Database', risk: 'Tinggi', description: 'Server database relasional PostgreSQL.' },
  { port: 5555, protocol: 'TCP', service: 'ADB Wireless', category: 'Remote', risk: 'Tinggi', description: 'Android Debug Bridge TCP/IP. Nonaktifkan bila tidak dipakai.' },
  { port: 5900, protocol: 'TCP', service: 'VNC', category: 'Remote', risk: 'Tinggi', description: 'Remote desktop grafis VNC.' },
  { port: 6379, protocol: 'TCP', service: 'Redis', category: 'Database', risk: 'Tinggi', description: 'In-memory key-value store/cache Redis.' },
  { port: 8080, protocol: 'TCP', service: 'HTTP Alt / Proxy', category: 'Web', risk: 'Sedang', description: 'Port alternatif web server & proxy HTTP.' },
  { port: 8443, protocol: 'TCP', service: 'HTTPS Alt', category: 'Web', risk: 'Rendah', description: 'Port alternatif HTTPS/dashboard admin.' },
  { port: 8883, protocol: 'TCP', service: 'MQTTS', category: 'Security', risk: 'Rendah', description: 'MQTT IoT terenkripsi TLS.' },
  { port: 9000, protocol: 'TCP', service: 'PHP-FPM / MinIO', category: 'Web', risk: 'Sedang', description: 'FastCGI / Object storage lokal.' },
  { port: 25565, protocol: 'TCP', service: 'Minecraft', category: 'Gaming', risk: 'Rendah', description: 'Server multiplayer Minecraft Java.' },
  { port: 27015, protocol: 'TCP/UDP', service: 'Source / Steam', category: 'Gaming', risk: 'Rendah', description: 'Server game Steam & Source engine.' },
  { port: 27017, protocol: 'TCP', service: 'MongoDB', category: 'Database', risk: 'Tinggi', description: 'Database NoSQL MongoDB.' },
  { port: 51820, protocol: 'UDP', service: 'WireGuard', category: 'Security', risk: 'Rendah', description: 'Protokol VPN modern cepat & ringan WireGuard.' },
];

export const PORT_CATEGORIES = ['Semua', 'Web', 'Security', 'Network', 'Remote', 'Database', 'Mail', 'Streaming', 'Gaming'] as const;

export function searchPorts(query: string, category = 'Semua'): NetworkPort[] {
  const q = query.trim().toLowerCase();
  return NETWORK_PORTS.filter((p) => {
    if (category !== 'Semua' && p.category !== category) return false;
    if (!q) return true;
    return (
      String(p.port).includes(q) ||
      p.service.toLowerCase().includes(q) ||
      p.description.toLowerCase().includes(q) ||
      p.protocol.toLowerCase().includes(q)
    );
  });
}
