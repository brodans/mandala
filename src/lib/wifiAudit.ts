/**
 * Wi-Fi security posture audit.
 *
 * Defensive analysis of scan results inspired by the checks performed by
 * Fluxion (target security enumeration / evil-twin awareness) and wifi.py
 * (AP capability inspection). Pure functions, no network side effects.
 */
import type { WifiNetwork } from '../types';
import { channelFor, freqBand, securityAudit, vendorFromBssid } from './wifiAnalysis';

export type FindingSeverity = 'critical' | 'high' | 'medium' | 'low' | 'good';

export interface AuditFinding {
  id: string;
  title: string;
  detail: string;
  severity: FindingSeverity;
  recommendation?: string;
}

export interface CapabilityProfile {
  raw: string;
  wpa3: boolean;
  sae: boolean;
  wpa2: boolean;
  wpa: boolean;
  wep: boolean;
  open: boolean;
  wps: boolean;
  enterprise: boolean;
  psk: boolean;
  tkip: boolean;
  ccmp: boolean;
  gcmp: boolean;
  ft: boolean;
  pmf: boolean;
}

export interface NetworkAudit {
  network: WifiNetwork;
  channel: number;
  band: string;
  vendor: string;
  caps: CapabilityProfile;
  score: number;
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  findings: AuditFinding[];
}

export type EvilTwinVerdict = 'high' | 'medium';

export interface EvilTwinSuspect {
  ssid: string;
  bssids: { bssid: string; security: string; rssi: number; vendor: string; caps: CapabilityProfile }[];
  verdict: EvilTwinVerdict;
  reason: string;
}

export interface ScanAudit {
  generatedAt: number;
  total: number;
  averageScore: number;
  counts: {
    open: number;
    wep: number;
    legacyWpa: number;
    wps: number;
    wpa3: number;
    enterprise: number;
    weak: number;
  };
  networks: NetworkAudit[];
  evilTwins: EvilTwinSuspect[];
  recommendations: string[];
}

export function parseCapabilities(rawInput: string): CapabilityProfile {
  const raw = rawInput || '';
  const upper = raw.toUpperCase();
  const tokens = (upper.match(/\[([^\]]+)\]/g) || []).map((t) => t.slice(1, -1).trim());
  const list = tokens.length ? tokens : upper.split(/[\s,;]+/).filter(Boolean);

  const caps: CapabilityProfile = {
    raw,
    wpa3: false,
    sae: false,
    wpa2: false,
    wpa: false,
    wep: false,
    open: false,
    wps: false,
    enterprise: false,
    psk: false,
    tkip: false,
    ccmp: false,
    gcmp: false,
    ft: false,
    pmf: false,
  };

  for (const token of list) {
    const t = token.trim();
    if (!t) continue;
    if (/\bWPS\b/.test(t)) caps.wps = true;
    if (t.includes('SAE')) {
      caps.sae = true;
      caps.wpa3 = true;
    }
    if (t.includes('WPA3')) caps.wpa3 = true;
    if (t.startsWith('RSN')) {
      // RSN-SAE is WPA3, RSN-PSK/RSN-EAP is WPA2 (RSN IE).
      if (!t.includes('SAE')) caps.wpa2 = true;
    }
    if (t.startsWith('WPA2')) caps.wpa2 = true;
    if (t.startsWith('WPA-') || t === 'WPA') caps.wpa = true;
    if (t.startsWith('WEP')) caps.wep = true;
    if (t.includes('802.1X') || t.includes('EAP') || t.includes('ENTERPRISE')) caps.enterprise = true;
    if (t.includes('PSK')) caps.psk = true;
    if (t.includes('TKIP')) caps.tkip = true;
    if (t.includes('CCMP')) caps.ccmp = true;
    if (t.includes('GCMP')) caps.gcmp = true;
    if (/(^|-)FT(-|$)/.test(t)) caps.ft = true;
    if (t.includes('PMF') || t.includes('MFP')) caps.pmf = true;
  }

  const hasSec = caps.wpa3 || caps.wpa2 || caps.wpa || caps.wep;
  if (!hasSec) {
    // Capability strings for open networks are usually "[ESS]" or "[IBSS]".
    caps.open = !/(WPA|RSN|WEP|SAE)/.test(upper);
  }

  return caps;
}

function gradeFor(score: number): NetworkAudit['grade'] {
  if (score >= 90) return 'A';
  if (score >= 75) return 'B';
  if (score >= 55) return 'C';
  if (score >= 35) return 'D';
  return 'F';
}

export function gradeColor(grade: NetworkAudit['grade']): string {
  if (grade === 'A') return 'var(--good)';
  if (grade === 'B') return '#84cc16';
  if (grade === 'C') return 'var(--warn)';
  if (grade === 'D') return '#fb923c';
  return 'var(--bad)';
}

export function severityColor(severity: FindingSeverity): string {
  switch (severity) {
    case 'critical':
    case 'high':
      return 'var(--bad)';
    case 'medium':
      return 'var(--warn)';
    case 'low':
      return 'var(--muted)';
    case 'good':
      return 'var(--good)';
  }
}

export function severityLabel(severity: FindingSeverity): string {
  switch (severity) {
    case 'critical': return 'Kritis';
    case 'high': return 'Tinggi';
    case 'medium': return 'Sedang';
    case 'low': return 'Info';
    case 'good': return 'Baik';
  }
}

export function auditNetwork(net: WifiNetwork): NetworkAudit {
  const caps = parseCapabilities(net.security || '');
  const findings: AuditFinding[] = [];
  let score = 100;

  if (caps.open && !caps.wep) {
    score = 0;
    findings.push({
      id: 'open',
      title: 'Jaringan terbuka tanpa enkripsi',
      detail: 'Trafik Wi-Fi tidak terenkripsi dan dapat disadap oleh perangkat di sekitar.',
      severity: 'critical',
      recommendation: 'Aktifkan WPA2-PSK (AES) atau WPA3-SAE dengan kata sandi kuat.',
    });
  }

  if (caps.wep) {
    score = Math.min(score, 10);
    findings.push({
      id: 'wep',
      title: 'Enkripsi WEP (usang)',
      detail: 'WEP dapat dipecahkan dalam hitungan menit dengan perangkat standar.',
      severity: 'critical',
      recommendation: 'Ganti ke WPA2-PSK (AES) atau WPA3-SAE. Perbarui firmware router.',
    });
  }

  if (caps.wpa) {
    score -= 35;
    findings.push({
      id: 'wpa1',
      title: 'WPA versi lama (WPA1/TKIP)',
      detail: 'WPA1 dan TKIP memiliki kelemahan kriptografis dan tidak lagi direkomendasikan.',
      severity: 'high',
      recommendation: 'Gunakan mode WPA2/WPA3 saja (AES/CCMP/GCMP).',
    });
  }

  if (caps.tkip) {
    score -= 15;
    findings.push({
      id: 'tkip',
      title: 'Cipher TKIP aktif',
      detail: 'TKIP merupakan cipher legacy yang lemah; matikan kompatibilitas TKIP.',
      severity: 'high',
      recommendation: 'Batasi cipher ke AES (CCMP/GCMP).',
    });
  }

  if (caps.wps) {
    score -= 30;
    findings.push({
      id: 'wps',
      title: 'WPS aktif',
      detail: 'WPS rentan terhadap brute-force PIN (termasuk Pixie Dust) yang dapat membuka akses jaringan.',
      severity: 'high',
      recommendation: 'Nonaktifkan WPS di pengaturan router.',
    });
  }

  if (caps.wpa3) {
    findings.push({
      id: 'wpa3',
      title: 'WPA3/SAE tersedia',
      detail: 'Menggunakan autentikasi modern yang tahan terhadap serangan offline dictionary.',
      severity: 'good',
    });
    if (!caps.pmf) {
      // PMF is mandatory for WPA3 but capability strings do not always expose it.
      score += 0;
    }
  } else if (caps.wpa2) {
    score -= 12;
    findings.push({
      id: 'wpa2-only',
      title: 'WPA2 tanpa WPA3',
      detail: 'WPA2-PSK masih dapat diaudit secara offline jika handshake 4-way berhasil ditangkap dan kata sandinya lemah.',
      severity: 'medium',
      recommendation: 'Aktifkan WPA2/WPA3 mixed atau WPA3 jika perangkat mendukung, dan gunakan kata sandi panjang.',
    });
    if (caps.enterprise) {
      findings.push({
        id: 'enterprise',
        title: 'WPA-Enterprise (802.1X)',
        detail: 'Autentikasi terpusat; pastikan sertifikat server diverifikasi oleh klien.',
        severity: 'good',
      });
    }
  }

  if (!net.ssid) {
    score -= 5;
    findings.push({
      id: 'hidden',
      title: 'SSID tersembunyi',
      detail: 'SSID tersembunyi bukan mekanisme keamanan dan mudah ditemukan kembali dari beacon/probe.',
      severity: 'low',
      recommendation: 'Andalkan enkripsi WPA2/WPA3, bukan menyembunyikan SSID.',
    });
  }

  if (caps.enterprise && !caps.wpa2 && !caps.wpa3 && !caps.open) {
    score -= 10;
    findings.push({
      id: 'enterprise-legacy',
      title: 'Enterprise legacy',
      detail: 'Periksa konfigurasi 802.1X dan sertifikat server.',
      severity: 'medium',
    });
  }

  if (!caps.open && !caps.wep && !caps.wpa && !caps.wpa2 && !caps.wpa3) {
    const fallback = securityAudit(net.security || '');
    if (fallback.score <= 1) {
      score = Math.min(score, 10);
      findings.push({
        id: 'unknown',
        title: 'Tipe keamanan tidak dikenali',
        detail: `Capability mentah: ${net.security || '(kosong)'}`,
        severity: 'medium',
        recommendation: 'Verifikasi pengaturan keamanan router secara manual.',
      });
    }
  }

  // A WPA2 network with an enterprise-grade profile is safer than PSK-only for
  // credential theft, but we keep the score model simple and predictable.
  score = Math.max(0, Math.min(100, Math.round(score)));

  return {
    network: net,
    channel: net.channel || channelFor(net.frequency),
    band: freqBand(net.frequency),
    vendor: vendorFromBssid(net.bssid || ''),
    caps,
    score,
    grade: gradeFor(score),
    findings,
  };
}

function normalizeSsid(ssid: string): string {
  return (ssid || '').trim().toLowerCase();
}

export function detectEvilTwins(networks: WifiNetwork[]): EvilTwinSuspect[] {
  const groups = new Map<string, WifiNetwork[]>();
  for (const net of networks || []) {
    const key = normalizeSsid(net.ssid);
    if (!key) continue;
    const arr = groups.get(key) || [];
    arr.push(net);
    groups.set(key, arr);
  }

  const out: EvilTwinSuspect[] = [];
  for (const [key, group] of groups) {
    const uniqueBssids = new Map<string, WifiNetwork>();
    for (const n of group) {
      const b = (n.bssid || '').toUpperCase();
      if (!b) continue;
      if (!uniqueBssids.has(b)) uniqueBssids.set(b, n);
    }
    if (uniqueBssids.size < 2) continue;

    const list = [...uniqueBssids.values()].map((n) => {
      const caps = parseCapabilities(n.security || '');
      return {
        bssid: n.bssid,
        security: n.security || '',
        rssi: n.rssi,
        vendor: vendorFromBssid(n.bssid || ''),
        caps,
      };
    });

    const secureStates = new Set(list.map((b) => {
      if (b.caps.open) return 'open';
      if (b.caps.wep) return 'wep';
      if (b.caps.wpa3) return 'wpa3';
      if (b.caps.wpa2) return 'wpa2';
      if (b.caps.wpa) return 'wpa';
      return 'unknown';
    }));
    const hasOpen = list.some((b) => b.caps.open || b.caps.wep);
    const hasStrong = list.some((b) => b.caps.wpa2 || b.caps.wpa3);
    const vendorSet = new Set(list.map((b) => b.vendor).filter(Boolean));

    if (hasOpen && hasStrong) {
      out.push({
        ssid: group[0]?.ssid || key,
        bssids: list,
        verdict: 'high',
        reason: 'SSID yang sama dipancarkan dengan keamanan berbeda (terbuka/lemah dan terenkripsi). Ini pola khas evil twin / captive portal palsu. Verifikasi BSSID router Anda.',
      });
    } else if (secureStates.size > 1 || vendorSet.size > 1) {
      out.push({
        ssid: group[0]?.ssid || key,
        bssids: list,
        verdict: 'medium',
        reason: vendorSet.size > 1
          ? 'Beberapa BSSID dengan vendor berbeda memakai SSID sama. Bisa jadi mesh/extender, tetapi patut diverifikasi.'
          : 'Beberapa BSSID memakai SSID sama dengan profil keamanan berbeda. Verifikasi perangkat yang sah.',
      });
    }
  }

  return out.sort((a, b) => (a.verdict === b.verdict ? 0 : a.verdict === 'high' ? -1 : 1));
}

export function auditScan(networks: WifiNetwork[]): ScanAudit {
  const list = (networks || []).map(auditNetwork);
  const counts = {
    open: 0,
    wep: 0,
    legacyWpa: 0,
    wps: 0,
    wpa3: 0,
    enterprise: 0,
    weak: 0,
  };
  for (const a of list) {
    if (a.caps.open) counts.open += 1;
    if (a.caps.wep) counts.wep += 1;
    if (a.caps.wpa) counts.legacyWpa += 1;
    if (a.caps.wps) counts.wps += 1;
    if (a.caps.wpa3) counts.wpa3 += 1;
    if (a.caps.enterprise) counts.enterprise += 1;
    if (a.score < 55) counts.weak += 1;
  }
  const averageScore = list.length
    ? Math.round(list.reduce((acc, a) => acc + a.score, 0) / list.length)
    : 0;

  const evilTwins = detectEvilTwins(networks || []);

  const recommendations: string[] = [];
  if (counts.open > 0) recommendations.push(`${counts.open} jaringan terbuka terdeteksi — jangan lakukan transaksi sensitif di jaringan tanpa enkripsi.`);
  if (counts.wep > 0) recommendations.push(`${counts.wep} jaringan memakai WEP — segera migrasi ke WPA2/WPA3.`);
  if (counts.legacyWpa > 0) recommendations.push(`${counts.legacyWpa} jaringan masih memakai WPA1/TKIP.`);
  if (counts.wps > 0) recommendations.push(`${counts.wps} jaringan mengaktifkan WPS — nonaktifkan untuk mencegah brute-force PIN.`);
  if (evilTwins.length > 0) recommendations.push(`${evilTwins.length} SSID ganda mencurigakan terdeteksi — waspadai evil twin saat terhubung.`);
  if (list.length > 0 && counts.wpa3 === 0) recommendations.push('Tidak ada AP WPA3 terdeteksi di sekitar; pertimbangkan upgrade router ke WPA3/WPA2-WPA3 mixed.');
  if (list.length === 0) recommendations.push('Belum ada data scan. Jalankan pemindaian untuk memulai audit.');

  return {
    generatedAt: Date.now(),
    total: list.length,
    averageScore,
    counts,
    networks: list,
    evilTwins,
    recommendations,
  };
}

export function previewSecurityLabel(net: WifiNetwork): string {
  const caps = parseCapabilities(net.security || '');
  if (caps.wpa3) return 'WPA3';
  if (caps.wpa2) return 'WPA2';
  if (caps.wpa) return 'WPA';
  if (caps.wep) return 'WEP';
  if (caps.open) return 'Open';
  return securityAudit(net.security || '').label;
}
