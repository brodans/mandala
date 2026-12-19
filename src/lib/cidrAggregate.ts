import { ipToInt, intToIp, isValidIpv4 } from './subnet';

export interface CidrRangeBlock {
  cidr: string;
  first: string;
  last: string;
  count: number;
}

/**
 * Converts an arbitrary inclusive IPv4 range [startIp, endIp] into the minimal list of CIDR blocks.
 */
export function ipRangeToCidrs(startIp: string, endIp: string): CidrRangeBlock[] {
  if (!isValidIpv4(startIp) || !isValidIpv4(endIp)) return [];
  let start = ipToInt(startIp);
  const end = ipToInt(endIp);
  if (start > end) return [];

  const blocks: CidrRangeBlock[] = [];
  let guard = 0;
  while (start <= end && guard < 128) {
    guard++;
    let maxSize = 32;
    while (maxSize > 0) {
      const mask = maxSize === 1 ? 0 : (0xffffffff << (32 - (maxSize - 1))) >>> 0;
      const base = (start & mask) >>> 0;
      if (base !== start) break;
      const blockSize = Math.pow(2, 32 - (maxSize - 1));
      if (start + blockSize - 1 > end) break;
      maxSize--;
    }
    const size = Math.pow(2, 32 - maxSize);
    blocks.push({
      cidr: `${intToIp(start)}/${maxSize}`,
      first: intToIp(start),
      last: intToIp((start + size - 1) >>> 0),
      count: size,
    });
    if (start + size > 0xffffffff) break;
    start = (start + size) >>> 0;
  }
  return blocks;
}

export function supernetTwoCidrs(ipA: string, cidrA: number, ipB: string, cidrB: number): string | null {
  if (!isValidIpv4(ipA) || !isValidIpv4(ipB)) return null;
  const a = ipToInt(ipA);
  const b = ipToInt(ipB);
  const minPrefix = Math.min(Math.max(0, cidrA), Math.max(0, cidrB), 32);
  let p = minPrefix;
  while (p > 0) {
    const mask = (0xffffffff << (32 - p)) >>> 0;
    if (((a & mask) >>> 0) === ((b & mask) >>> 0)) {
      return `${intToIp((a & mask) >>> 0)}/${p}`;
    }
    p--;
  }
  return '0.0.0.0/0';
}

export function generateRandomPrivateIp(subnet: '10' | '172' | '192' = '192'): string {
  const rand = (max: number) => Math.floor(Math.random() * max);
  if (subnet === '10') return `10.${rand(256)}.${rand(256)}.${1 + rand(254)}`;
  if (subnet === '172') return `172.${16 + rand(16)}.${rand(256)}.${1 + rand(254)}`;
  return `192.168.${rand(256)}.${1 + rand(254)}`;
}
