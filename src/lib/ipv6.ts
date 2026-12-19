import { expandIpv6, compressIpv6 } from './subnet';

export interface Ipv6Analysis {
  valid: boolean;
  expanded: string;
  compressed: string;
  prefixLen: number;
  type: string;
  networkPrefix: string;
  totalSubnets64: string;
  note: string;
}

export function classifyIpv6(expanded: string): { type: string; note: string } {
  const e = expanded.toLowerCase();
  if (e === '0000:0000:0000:0000:0000:0000:0000:0001') {
    return { type: 'Loopback (::1)', note: 'Alamat lokal host (setara 127.0.0.1 di IPv4).' };
  }
  if (e === '0000:0000:0000:0000:0000:0000:0000:0000') {
    return { type: 'Unspecified (::)', note: 'Menunjukkan tidak adanya alamat (setara 0.0.0.0).' };
  }
  if (e.startsWith('fe80:') || e.startsWith('fe9') || e.startsWith('fea') || e.startsWith('feb')) {
    return { type: 'Link-Local (fe80::/10)', note: 'Hanya valid dalam satu segmen LAN / link lokal.' };
  }
  if (e.startsWith('fc') || e.startsWith('fd')) {
    return { type: 'Unique Local / ULA (fc00::/7)', note: 'Alamat privat IPv6 (mirip RFC 1918 pada IPv4).' };
  }
  if (e.startsWith('ff')) {
    return { type: 'Multicast (ff00::/8)', note: 'Digunakan untuk komunikasi grup multicast.' };
  }
  if (e.startsWith('2001:0db8:')) {
    return { type: 'Documentation (2001:db8::/32)', note: 'Khusus contoh/dokumentasi teknis (RFC 3849).' };
  }
  if (e.startsWith('2') || e.startsWith('3')) {
    return { type: 'Global Unicast (2000::/3)', note: 'Alamat IPv6 publik yang dapat dirutekan di internet.' };
  }
  return { type: 'Reserved / Khusus', note: 'Dialokasikan IANA untuk kebutuhan protokol khusus.' };
}

export function analyzeIpv6(input: string): Ipv6Analysis | null {
  const [addrPart, prefixPart] = input.trim().split('/');
  const expanded = expandIpv6(addrPart);
  if (!expanded) return null;
  const compressed = compressIpv6(expanded) || expanded;
  const prefixLen = prefixPart !== undefined ? Math.max(0, Math.min(128, Number(prefixPart) || 64)) : 64;
  const { type, note } = classifyIpv6(expanded);

  const groups = expanded.split(':').map((g) => parseInt(g, 16));
  const netGroups = [...groups];
  for (let i = 0; i < 8; i++) {
    const bitStart = i * 16;
    const bitEnd = bitStart + 16;
    if (prefixLen <= bitStart) {
      netGroups[i] = 0;
    } else if (prefixLen < bitEnd) {
      const keep = prefixLen - bitStart;
      const mask = (0xffff << (16 - keep)) & 0xffff;
      netGroups[i] = netGroups[i] & mask;
    }
  }
  const netExpanded = netGroups.map((g) => g.toString(16).padStart(4, '0')).join(':');
  const networkPrefix = compressIpv6(netExpanded) || netExpanded;

  const subnets64 = prefixLen <= 64 ? `2^${64 - prefixLen} (${Math.pow(2, Math.min(30, 64 - prefixLen)).toLocaleString('id-ID')}${64 - prefixLen > 30 ? '+' : ''})` : 'Sub-subnet (< /64)';

  return {
    valid: true,
    expanded,
    compressed,
    prefixLen,
    type,
    networkPrefix: `${networkPrefix}/${prefixLen}`,
    totalSubnets64: subnets64,
    note,
  };
}

export function macToEui64(mac: string, prefix = 'fe80::'): string | null {
  const hex = mac.replace(/[^0-9a-fA-F]/g, '').toLowerCase();
  if (hex.length !== 12) return null;
  const firstByte = parseInt(hex.slice(0, 2), 16) ^ 0x02;
  const flipped = firstByte.toString(16).padStart(2, '0');
  const eui = `${flipped}${hex.slice(2, 6)}fffe${hex.slice(6, 12)}`;
  const groups = eui.match(/.{1,4}/g) || [];
  const raw = `${prefix.replace(/::$/, '')}::${groups.join(':')}`;
  return compressIpv6(raw) || raw;
}
