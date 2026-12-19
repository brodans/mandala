export interface DnsPreset {
  id: string;
  name: string;
  ipv4Primary: string;
  ipv4Secondary: string;
  ipv6Primary: string;
  dotHostname: string;
  dohUrl: string;
  tags: string[];
  description: string;
}

export const DNS_PRESETS: DnsPreset[] = [
  {
    id: 'cloudflare',
    name: 'Cloudflare',
    ipv4Primary: '1.1.1.1',
    ipv4Secondary: '1.0.0.1',
    ipv6Primary: '2606:4700:4700::1111',
    dotHostname: '1dot1dot1dot1.cloudflare-dns.com',
    dohUrl: 'https://cloudflare-dns.com/dns-query',
    tags: ['Tercepat', 'Privasi'],
    description: 'DNS publik berlatensi sangat rendah dengan dukungan DNS-over-HTTPS & DNS-over-TLS.',
  },
  {
    id: 'cloudflare-family',
    name: 'Cloudflare Malware + Adult',
    ipv4Primary: '1.1.1.3',
    ipv4Secondary: '1.0.0.3',
    ipv6Primary: '2606:4700:4700::1113',
    dotHostname: 'family.cloudflare-dns.com',
    dohUrl: 'https://family.cloudflare-dns.com/dns-query',
    tags: ['Keamanan', 'Keluarga'],
    description: 'Memblokir domain malware dan konten dewasa secara otomatis.',
  },
  {
    id: 'google',
    name: 'Google Public DNS',
    ipv4Primary: '8.8.8.8',
    ipv4Secondary: '8.8.4.4',
    ipv6Primary: '2001:4860:4860::8888',
    dotHostname: 'dns.google',
    dohUrl: 'https://dns.google/resolve',
    tags: ['Stabil', 'Global'],
    description: 'Resolusi sangat stabil dan didukung di hampir seluruh jaringan dunia.',
  },
  {
    id: 'quad9',
    name: 'Quad9 Security',
    ipv4Primary: '9.9.9.9',
    ipv4Secondary: '149.112.112.112',
    ipv6Primary: '2620:fe::fe',
    dotHostname: 'dns.quad9.net',
    dohUrl: 'https://dns.quad9.net:5053/dns-query',
    tags: ['Keamanan', 'Privasi'],
    description: 'Fokus memblokir phishing, malware, dan botnet tanpa mencatat log IP.',
  },
  {
    id: 'adguard',
    name: 'AdGuard DNS',
    ipv4Primary: '94.140.14.14',
    ipv4Secondary: '94.140.15.15',
    ipv6Primary: '2a10:50c0::ad1:ff',
    dotHostname: 'dns.adguard-dns.com',
    dohUrl: 'https://dns.adguard-dns.com/dns-query',
    tags: ['AdBlock', 'Privasi'],
    description: 'Memblokir iklan, pelacak (tracker), dan domain berbahaya langsung di level DNS.',
  },
  {
    id: 'opendns',
    name: 'Cisco OpenDNS',
    ipv4Primary: '208.67.222.222',
    ipv4Secondary: '208.67.220.220',
    ipv6Primary: '2620:119:35::35',
    dotHostname: 'doh.opendns.com',
    dohUrl: 'https://doh.opendns.com/dns-query',
    tags: ['Stabil', 'Enterprise'],
    description: 'Layanan DNS matang milik Cisco dengan proteksi phishing.',
  },
];

export interface DohBenchResult {
  id: string;
  name: string;
  ms: number | null;
  ok: boolean;
  error?: string;
}

export async function benchmarkDohResolvers(domain = 'cloudflare.com'): Promise<DohBenchResult[]> {
  const results: DohBenchResult[] = [];
  await Promise.all(
    DNS_PRESETS.filter((d) => d.id === 'cloudflare' || d.id === 'google' || d.id === 'quad9' || d.id === 'adguard').map(async (d) => {
      const t0 = performance.now();
      try {
        const sep = d.dohUrl.includes('?') ? '&' : '?';
        const res = await fetch(`${d.dohUrl}${sep}name=${encodeURIComponent(domain)}&type=A`, {
          headers: { accept: 'application/dns-json' },
          cache: 'no-store',
        });
        const ms = Math.round(performance.now() - t0);
        results.push({ id: d.id, name: d.name, ms, ok: res.ok });
      } catch (e: any) {
        results.push({ id: d.id, name: d.name, ms: null, ok: false, error: e?.message || 'CORS / Blocked' });
      }
    })
  );
  return results.sort((a, b) => (a.ms ?? 99999) - (b.ms ?? 99999));
}
