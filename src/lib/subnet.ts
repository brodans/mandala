export interface SubnetResult {
  inputIp: string;
  cidr: number;
  netmask: string;
  wildcardMask: string;
  networkAddress: string;
  broadcastAddress: string;
  firstUsable: string;
  lastUsable: string;
  totalAddresses: number;
  usableHosts: number;
  ipClass: string;
  ipType: string;
  binaryIp: string;
  binaryMask: string;
  hexIp: string;
  integerIp: number;
}

export function isValidIpv4(ip: string): boolean {
  const parts = ip.trim().split('.');
  if (parts.length !== 4) return false;
  return parts.every((p) => {
    if (!/^\d+$/.test(p)) return false;
    const n = Number(p);
    return n >= 0 && n <= 255;
  });
}

export function ipToInt(ip: string): number {
  const [a, b, c, d] = ip.trim().split('.').map(Number);
  return (((a << 24) | (b << 16) | (c << 8) | d) >>> 0);
}

export function intToIp(num: number): string {
  const n = num >>> 0;
  return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
}

export function intToBinary(num: number): string {
  return (num >>> 0)
    .toString(2)
    .padStart(32, '0')
    .replace(/(.{8})(?=.)/g, '$1.');
}

export function intToHex(num: number): string {
  return (num >>> 0)
    .toString(16)
    .toUpperCase()
    .padStart(8, '0')
    .replace(/(.{2})(?=.)/g, '$1:');
}

export function cidrToMaskInt(cidr: number): number {
  const c = Math.max(0, Math.min(32, Math.floor(cidr)));
  return c === 0 ? 0 : (0xffffffff << (32 - c)) >>> 0;
}

export function getIpClass(firstOctet: number): string {
  if (firstOctet <= 127) return 'A';
  if (firstOctet <= 191) return 'B';
  if (firstOctet <= 223) return 'C';
  if (firstOctet <= 239) return 'D (Multicast)';
  return 'E (Eksperimental)';
}

export function getIpType(ipInt: number): string {
  const first = (ipInt >>> 24) & 255;
  const second = (ipInt >>> 16) & 255;
  if (first === 10) return 'Privat (RFC 1918)';
  if (first === 172 && second >= 16 && second <= 31) return 'Privat (RFC 1918)';
  if (first === 192 && second === 168) return 'Privat (RFC 1918)';
  if (first === 127) return 'Loopback (RFC 1122)';
  if (first === 169 && second === 254) return 'Link-Local / APIPA (RFC 3927)';
  if (first === 100 && second >= 64 && second <= 127) return 'CGNAT / Carrier-Grade NAT (RFC 6598)';
  if (first >= 224 && first <= 239) return 'Multicast (RFC 5771)';
  if (first >= 240) return 'Reserved';
  return 'Publik (Routable)';
}

export function calculateSubnet(ip: string, cidr: number): SubnetResult | null {
  if (!isValidIpv4(ip)) return null;
  const safeCidr = Math.max(0, Math.min(32, Math.floor(cidr)));
  const ipInt = ipToInt(ip);
  const maskInt = cidrToMaskInt(safeCidr);
  const wildcardInt = (~maskInt) >>> 0;
  const networkInt = (ipInt & maskInt) >>> 0;
  const broadcastInt = (networkInt | wildcardInt) >>> 0;
  const totalAddresses = Math.pow(2, 32 - safeCidr);
  const usableHosts = safeCidr === 32 ? 1 : safeCidr === 31 ? 2 : Math.max(0, totalAddresses - 2);
  const firstUsableInt = safeCidr >= 31 ? networkInt : (networkInt + 1) >>> 0;
  const lastUsableInt = safeCidr >= 31 ? broadcastInt : (broadcastInt - 1) >>> 0;

  return {
    inputIp: ip.trim(),
    cidr: safeCidr,
    netmask: intToIp(maskInt),
    wildcardMask: intToIp(wildcardInt),
    networkAddress: intToIp(networkInt),
    broadcastAddress: intToIp(broadcastInt),
    firstUsable: intToIp(firstUsableInt),
    lastUsable: intToIp(lastUsableInt),
    totalAddresses,
    usableHosts,
    ipClass: getIpClass((ipInt >>> 24) & 255),
    ipType: getIpType(ipInt),
    binaryIp: intToBinary(ipInt),
    binaryMask: intToBinary(maskInt),
    hexIp: intToHex(ipInt),
    integerIp: ipInt,
  };
}

export interface VlsmBlock {
  network: string;
  cidr: number;
  range: string;
  broadcast: string;
  usable: number;
}

export function splitSubnet(ip: string, parentCidr: number, targetCidr: number, maxBlocks = 16): VlsmBlock[] {
  if (!isValidIpv4(ip)) return [];
  const p = Math.max(0, Math.min(32, parentCidr));
  const t = Math.max(p, Math.min(32, targetCidr));
  const parentNet = (ipToInt(ip) & cidrToMaskInt(p)) >>> 0;
  const count = Math.min(maxBlocks, Math.pow(2, t - p));
  const step = Math.pow(2, 32 - t);
  const blocks: VlsmBlock[] = [];
  for (let i = 0; i < count; i++) {
    const net = (parentNet + i * step) >>> 0;
    const bcast = (net + step - 1) >>> 0;
    const first = t >= 31 ? net : (net + 1) >>> 0;
    const last = t >= 31 ? bcast : (bcast - 1) >>> 0;
    blocks.push({
      network: `${intToIp(net)}/${t}`,
      cidr: t,
      range: `${intToIp(first)} – ${intToIp(last)}`,
      broadcast: intToIp(bcast),
      usable: t === 32 ? 1 : t === 31 ? 2 : Math.max(0, step - 2),
    });
  }
  return blocks;
}

export function isIpInCidr(ip: string, cidrNotation: string): boolean {
  const [net, prefixStr] = cidrNotation.trim().split('/');
  if (!isValidIpv4(ip) || !isValidIpv4(net)) return false;
  const prefix = prefixStr !== undefined ? Number(prefixStr) : 32;
  if (!Number.isFinite(prefix) || prefix < 0 || prefix > 32) return false;
  const mask = cidrToMaskInt(prefix);
  return ((ipToInt(ip) & mask) >>> 0) === ((ipToInt(net) & mask) >>> 0);
}

export function expandIpv6(addr: string): string | null {
  const raw = addr.trim().toLowerCase();
  if (!raw || raw.includes(':::')) return null;
  const halves = raw.split('::');
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - (left.length + right.length);
  if (halves.length === 2 && missing < 1) return null;
  if (halves.length === 1 && left.length !== 8) return null;
  const groups = halves.length === 2 ? [...left, ...Array(missing).fill('0'), ...right] : left;
  if (!groups.every((g) => /^[0-9a-f]{1,4}$/.test(g))) return null;
  return groups.map((g) => g.padStart(4, '0')).join(':');
}

export function compressIpv6(addr: string): string | null {
  const expanded = expandIpv6(addr);
  if (!expanded) return null;
  const stripped = expanded.split(':').map((g) => g.replace(/^0+/, '') || '0');
  let bestStart = -1;
  let bestLen = 0;
  let curStart = -1;
  let curLen = 0;
  for (let i = 0; i < stripped.length; i++) {
    if (stripped[i] === '0') {
      if (curStart === -1) curStart = i;
      curLen++;
      if (curLen > bestLen) { bestStart = curStart; bestLen = curLen; }
    } else {
      curStart = -1; curLen = 0;
    }
  }
  if (bestLen < 2) return stripped.join(':');
  const head = stripped.slice(0, bestStart).join(':');
  const tail = stripped.slice(bestStart + bestLen).join(':');
  return `${head}::${tail}`;
}
