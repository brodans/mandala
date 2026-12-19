/**
 * Wi-Fi analysis helpers.
 *
 * Pure, dependency-free functions used by the analyzer UI. The same scoring
 * model is implemented in Rust (`analyze_wifi_channels`) so the UI can use the
 * native engine on Tauri and fall back to this module in the browser.
 */
import type { WifiNetwork } from '../types';
import { lookupVendor } from './oui';

export type WifiBand = '2.4' | '5' | '6' | 'unknown';

export interface ChannelRating {
  band: string;
  channel: number;
  score: number;
  aps: number;
  maxRssi: number;
}

export interface ApInput {
  ssid: string;
  bssid: string;
  rssi: number;
  frequency: number;
  channel: number;
}

export interface SecurityAudit {
  label: string;
  tone: string;
  score: number;
  note: string;
}

export function freqBand(freq: number): WifiBand {
  if (!freq) return 'unknown';
  if (freq >= 5925) return '6';
  if (freq > 5000) return '5';
  if (freq > 2400) return '2.4';
  return 'unknown';
}

export function bandLabel(freq: number): string {
  const b = freqBand(freq);
  if (b === '2.4') return '2.4 GHz';
  if (b === '5') return '5 GHz';
  if (b === '6') return '6 GHz';
  return `${freq || 0} MHz`;
}

export function channelWidth(freq: number, bw?: string): string {
  if (bw) return bw;
  if (freqBand(freq) === '2.4') return '20 MHz';
  if (freqBand(freq) === '5') return '20/40/80 MHz';
  return '-';
}

export function channelFor(freq: number): number {
  if (!freq) return 0;
  if (freq === 2484) return 14;
  if (freq >= 2412 && freq <= 2484) return Math.round((freq - 2412) / 5) + 1;
  if (freq >= 5000 && freq <= 5900) return Math.round((freq - 5000) / 5);
  if (freq >= 5925) return Math.round((freq - 5950) / 5) + 1;
  return 0;
}

export function signalScore(rssi: number): number {
  if (rssi >= -50) return 100;
  if (rssi <= -100) return 0;
  return Math.round(2 * (rssi + 100));
}

export function estimateDistanceMeters(dbm: number, freqMHz: number): number | null {
  // Free-space path loss approximation: d = 10 ^ ((27.55 - 20log10(f) + |RSSI|) / 20)
  if (!freqMHz || !dbm || dbm <= -127) return null;
  const exp = (27.55 - 20 * Math.log10(freqMHz) + Math.abs(dbm)) / 20;
  const d = Math.pow(10, exp);
  if (!isFinite(d) || d < 0) return null;
  return d;
}

export function fmtDistance(dbm: number, freqMHz: number): string {
  const d = estimateDistanceMeters(dbm, freqMHz);
  if (d == null) return '-';
  if (d < 1) return `${(d * 100).toFixed(0)} cm`;
  if (d < 100) return `${d.toFixed(1)} m`;
  return `${(d / 1000).toFixed(2)} km`;
}

export function securityAudit(sec: string): SecurityAudit {
  const s = (sec || '').toUpperCase();
  if (!s || s === 'UNKNOWN') {
    return { label: 'Unknown', tone: 'var(--muted)', score: 0, note: 'Tipe keamanan tidak terbaca.' };
  }
  if (s.includes('WPA3') || s.includes('SAE')) {
    return { label: 'Aman (WPA3)', tone: 'var(--good)', score: 4, note: 'Enkripsi modern, paling aman.' };
  }
  if (s.includes('WPA2') || s.includes('RSN')) {
    return { label: 'Cukup Aman (WPA2)', tone: '#84cc16', score: 3, note: 'Aman untuk umum, gunakan password kuat.' };
  }
  if (s.includes('WPA')) {
    return { label: 'Lemah (WPA)', tone: 'var(--warn)', score: 2, note: 'Standar lama, rawan.' };
  }
  if (s.includes('WEP')) {
    return { label: 'Tidak Aman (WEP)', tone: 'var(--bad)', score: 1, note: 'Sangat mudah dibobol.' };
  }
  if (s.includes('OPEN') || s.includes('NONE')) {
    return { label: 'Terbuka', tone: 'var(--bad)', score: 0, note: 'Tanpa enkripsi. Hindari transaksi sensitif.' };
  }
  return { label: sec, tone: 'var(--muted)', score: 1, note: 'Periksa konfigurasi router.' };
}

export function vendorFromBssid(bssid: string): string {
  return lookupVendor(bssid);
}

export function toApInput(net: WifiNetwork): ApInput {
  return {
    ssid: net.ssid || '',
    bssid: net.bssid || '',
    rssi: net.rssi ?? -127,
    frequency: net.frequency ?? 0,
    channel: net.channel || channelFor(net.frequency),
  };
}

/** Per-channel congestion score (higher is better). Mirrors the Rust engine. */
export function computeChannelRatings(aps: ApInput[]): ChannelRating[] {
  const buckets = new Map<string, { band: string; channel: number; aps: number; maxRssi: number }>();
  for (const ap of aps) {
    const band = freqBand(ap.frequency);
    if (band === 'unknown' || !ap.channel) continue;
    const key = `${band}:${ap.channel}`;
    const cur = buckets.get(key);
    if (cur) {
      cur.aps += 1;
      cur.maxRssi = Math.max(cur.maxRssi, ap.rssi);
    } else {
      buckets.set(key, { band, channel: ap.channel, aps: 1, maxRssi: ap.rssi });
    }
  }
  const out: ChannelRating[] = [];
  for (const b of buckets.values()) {
    const congestionPenalty = b.aps * 12;
    const strengthPenalty = Math.max(0, 100 + b.maxRssi);
    const score = Math.max(0, 100 - congestionPenalty - Math.round(strengthPenalty * 0.35));
    out.push({ band: b.band, channel: b.channel, score, aps: b.aps, maxRssi: b.maxRssi });
  }
  out.sort((a, b) => (a.band.localeCompare(b.band)) || (b.score - a.score) || (a.channel - b.channel));
  return out;
}

/** Best channel per band from a rating list. */
export function bestChannelPerBand(ratings: ChannelRating[]): Record<'2.4' | '5' | '6', ChannelRating | undefined> {
  const pick = (band: '2.4' | '5' | '6') => ratings
    .filter((r) => r.band === band)
    .sort((a, b) => (b.score - a.score) || (a.aps - b.aps) || (a.maxRssi - b.maxRssi))[0];
  return { '2.4': pick('2.4'), '5': pick('5'), '6': pick('6') };
}

/**
 * 2.4 GHz channels overlap in a 5-channel-wide window. This computes how much
 * interference each channel would receive from the currently visible APs.
 */
export function channelOverlap(aps: ApInput[], band: '2.4' | '5' = '2.4'): { channel: number; interference: number; aps: number }[] {
  const visible = aps.filter((a) => freqBand(a.frequency) === band && a.channel > 0);
  const channels = band === '2.4' ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14] : [];
  if (band === '5') {
    const seen = new Set(visible.map((a) => a.channel));
    for (const ch of seen) channels.push(ch);
    channels.sort((a, b) => a - b);
  }
  return channels.map((ch) => {
    let interference = 0;
    let count = 0;
    for (const ap of visible) {
      const dist = Math.abs(ap.channel - ch);
      if (dist === 0) { interference += 100; count += 1; continue; }
      if (band === '2.4' && dist <= 4) {
        interference += Math.round(100 * (1 - dist / 5) * 0.6);
        count += 1;
      }
    }
    return { channel: ch, interference, aps: count };
  });
}

export interface ChannelMeta {
  band: '2.4' | '5' | '6' | 'unknown';
  unii?: string;
  dfs: boolean;
  maxWidthMhz: number;
  nonOverlapping?: boolean;
}

const DFS_5GHZ = new Set([52, 56, 60, 64, 100, 104, 108, 112, 116, 120, 124, 128, 132, 136, 140, 144]);

/** Regulatory metadata for a Wi-Fi channel (UNII group, DFS flag, max width). */
export function channelMeta(channel: number, band: string): ChannelMeta {
  if (band === '2.4') {
    return {
      band: '2.4',
      dfs: false,
      maxWidthMhz: 40,
      nonOverlapping: channel === 1 || channel === 6 || channel === 11,
    };
  }
  if (band === '5') {
    let unii = '';
    if (channel >= 36 && channel <= 48) unii = 'UNII-1';
    else if (channel >= 52 && channel <= 64) unii = 'UNII-2A';
    else if (channel >= 100 && channel <= 144) unii = 'UNII-2C';
    else if (channel >= 149 && channel <= 165) unii = 'UNII-3';
    const maxWidthMhz = channel === 165 ? 20 : channel >= 132 && channel <= 140 ? 80 : channel >= 36 && channel <= 128 ? 160 : 80;
    return { band: '5', unii: unii || undefined, dfs: DFS_5GHZ.has(channel), maxWidthMhz };
  }
  if (band === '6') {
    return { band: '6', unii: 'UNII-5/6/7/8', dfs: false, maxWidthMhz: 160 };
  }
  return { band: 'unknown', dfs: false, maxWidthMhz: 0 };
}

export interface ChannelPlanEntry {
  band: '2.4' | '5' | '6';
  channel: number;
  score: number;
  aps: number;
  maxRssi: number;
  width: string;
  dfs: boolean;
  unii?: string;
  alternatives: number[];
  note: string;
}

/** Build a recommended channel plan per band from channel ratings. */
export function channelPlan(ratings: ChannelRating[]): ChannelPlanEntry[] {
  const out: ChannelPlanEntry[] = [];
  for (const band of ['2.4', '5', '6'] as const) {
    const sorted = ratings
      .filter((r) => r.band === band)
      .sort((a, b) => (b.score - a.score) || (a.aps - b.aps) || (a.channel - b.channel));
    if (!sorted.length) continue;
    const best = sorted[0];
    const meta = channelMeta(best.channel, band);
    let width: string;
    if (band === '2.4') width = best.score >= 70 ? '40 MHz' : '20 MHz';
    else if (band === '5') width = best.score >= 70 ? '80 MHz' : best.score >= 40 ? '40 MHz' : '20 MHz';
    else width = best.score >= 70 ? '160 MHz' : best.score >= 40 ? '80 MHz' : '40 MHz';
    const note = band === '2.4'
      ? (best.score >= 70 ? 'Channel lega; 40 MHz aman jika tidak ada interferensi berdekatan.' : 'Gunakan 20 MHz untuk mengurangi overlap dengan AP tetangga.')
      : meta.dfs
        ? 'Channel DFS: pastikan router mendukung radar detection (DFS) sebelum dipakai.'
        : best.score >= 70
          ? 'Channel bersih; lebar kanal besar dapat dipakai untuk throughput tinggi.'
          : 'Kepadatan sedang/tinggi; pertimbangkan lebar kanal lebih kecil atau channel alternatif.';
    out.push({
      band,
      channel: best.channel,
      score: best.score,
      aps: best.aps,
      maxRssi: best.maxRssi,
      width,
      dfs: meta.dfs,
      unii: meta.unii,
      alternatives: sorted.slice(1, 4).map((r) => r.channel),
      note,
    });
  }
  return out;
}
