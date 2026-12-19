import type { WifiNetwork } from '../types';

export interface WifiChannelInfo {
  channel: number;
  freqMhz: number;
  band: '2.4 GHz' | '5 GHz' | '6 GHz';
  unii?: string;
  dfs: boolean;
  nonOverlapping24?: boolean;
  maxWidthMhz: number;
}

export const WIFI_CHANNELS_24: WifiChannelInfo[] = [
  { channel: 1, freqMhz: 2412, band: '2.4 GHz', dfs: false, nonOverlapping24: true, maxWidthMhz: 40 },
  { channel: 2, freqMhz: 2417, band: '2.4 GHz', dfs: false, nonOverlapping24: false, maxWidthMhz: 40 },
  { channel: 3, freqMhz: 2422, band: '2.4 GHz', dfs: false, nonOverlapping24: false, maxWidthMhz: 40 },
  { channel: 4, freqMhz: 2427, band: '2.4 GHz', dfs: false, nonOverlapping24: false, maxWidthMhz: 40 },
  { channel: 5, freqMhz: 2432, band: '2.4 GHz', dfs: false, nonOverlapping24: false, maxWidthMhz: 40 },
  { channel: 6, freqMhz: 2437, band: '2.4 GHz', dfs: false, nonOverlapping24: true, maxWidthMhz: 40 },
  { channel: 7, freqMhz: 2442, band: '2.4 GHz', dfs: false, nonOverlapping24: false, maxWidthMhz: 40 },
  { channel: 8, freqMhz: 2447, band: '2.4 GHz', dfs: false, nonOverlapping24: false, maxWidthMhz: 40 },
  { channel: 9, freqMhz: 2452, band: '2.4 GHz', dfs: false, nonOverlapping24: false, maxWidthMhz: 40 },
  { channel: 10, freqMhz: 2457, band: '2.4 GHz', dfs: false, nonOverlapping24: false, maxWidthMhz: 40 },
  { channel: 11, freqMhz: 2462, band: '2.4 GHz', dfs: false, nonOverlapping24: true, maxWidthMhz: 40 },
  { channel: 12, freqMhz: 2467, band: '2.4 GHz', dfs: false, nonOverlapping24: false, maxWidthMhz: 40 },
  { channel: 13, freqMhz: 2472, band: '2.4 GHz', dfs: false, nonOverlapping24: false, maxWidthMhz: 40 },
];

export const WIFI_CHANNELS_5: WifiChannelInfo[] = [
  { channel: 36, freqMhz: 5180, band: '5 GHz', unii: 'UNII-1', dfs: false, maxWidthMhz: 160 },
  { channel: 40, freqMhz: 5200, band: '5 GHz', unii: 'UNII-1', dfs: false, maxWidthMhz: 160 },
  { channel: 44, freqMhz: 5220, band: '5 GHz', unii: 'UNII-1', dfs: false, maxWidthMhz: 160 },
  { channel: 48, freqMhz: 5240, band: '5 GHz', unii: 'UNII-1', dfs: false, maxWidthMhz: 160 },
  { channel: 52, freqMhz: 5260, band: '5 GHz', unii: 'UNII-2A', dfs: true, maxWidthMhz: 160 },
  { channel: 56, freqMhz: 5280, band: '5 GHz', unii: 'UNII-2A', dfs: true, maxWidthMhz: 160 },
  { channel: 60, freqMhz: 5300, band: '5 GHz', unii: 'UNII-2A', dfs: true, maxWidthMhz: 160 },
  { channel: 64, freqMhz: 5320, band: '5 GHz', unii: 'UNII-2A', dfs: true, maxWidthMhz: 160 },
  { channel: 100, freqMhz: 5500, band: '5 GHz', unii: 'UNII-2C', dfs: true, maxWidthMhz: 160 },
  { channel: 104, freqMhz: 5520, band: '5 GHz', unii: 'UNII-2C', dfs: true, maxWidthMhz: 160 },
  { channel: 108, freqMhz: 5540, band: '5 GHz', unii: 'UNII-2C', dfs: true, maxWidthMhz: 160 },
  { channel: 112, freqMhz: 5560, band: '5 GHz', unii: 'UNII-2C', dfs: true, maxWidthMhz: 160 },
  { channel: 116, freqMhz: 5580, band: '5 GHz', unii: 'UNII-2C', dfs: true, maxWidthMhz: 160 },
  { channel: 120, freqMhz: 5600, band: '5 GHz', unii: 'UNII-2C', dfs: true, maxWidthMhz: 160 },
  { channel: 124, freqMhz: 5620, band: '5 GHz', unii: 'UNII-2C', dfs: true, maxWidthMhz: 160 },
  { channel: 128, freqMhz: 5640, band: '5 GHz', unii: 'UNII-2C', dfs: true, maxWidthMhz: 160 },
  { channel: 132, freqMhz: 5660, band: '5 GHz', unii: 'UNII-2C', dfs: true, maxWidthMhz: 80 },
  { channel: 136, freqMhz: 5680, band: '5 GHz', unii: 'UNII-2C', dfs: true, maxWidthMhz: 80 },
  { channel: 140, freqMhz: 5700, band: '5 GHz', unii: 'UNII-2C', dfs: true, maxWidthMhz: 80 },
  { channel: 149, freqMhz: 5745, band: '5 GHz', unii: 'UNII-3', dfs: false, maxWidthMhz: 80 },
  { channel: 153, freqMhz: 5765, band: '5 GHz', unii: 'UNII-3', dfs: false, maxWidthMhz: 80 },
  { channel: 157, freqMhz: 5785, band: '5 GHz', unii: 'UNII-3', dfs: false, maxWidthMhz: 80 },
  { channel: 161, freqMhz: 5805, band: '5 GHz', unii: 'UNII-3', dfs: false, maxWidthMhz: 80 },
  { channel: 165, freqMhz: 5825, band: '5 GHz', unii: 'UNII-3', dfs: false, maxWidthMhz: 20 },
];

export interface ChannelRecommendation {
  channel: number;
  band: '2.4 GHz' | '5 GHz';
  score: number; // 0..100 (higher = less congested)
  overlappingAps: number;
  reason: string;
}

export function analyzeWifiChannelScores(networks: WifiNetwork[]): {
  best24: ChannelRecommendation;
  best5: ChannelRecommendation;
  scores24: ChannelRecommendation[];
  scores5: ChannelRecommendation[];
} {
  const nets24 = networks.filter((n) => n.frequency >= 2400 && n.frequency < 2500);
  const nets5 = networks.filter((n) => n.frequency >= 5000 && n.frequency < 5900);

  const scores24: ChannelRecommendation[] = [1, 6, 11].map((ch) => {
    let penalty = 0;
    let count = 0;
    for (const n of nets24) {
      const dist = Math.abs((n.channel || 0) - ch);
      if (dist <= 4) {
        count++;
        const powerFactor = Math.max(0.2, (n.rssi + 100) / 70);
        const overlapWeight = (5 - dist) / 5;
        penalty += powerFactor * overlapWeight * 28;
      }
    }
    const score = Math.max(0, Math.min(100, Math.round(100 - penalty)));
    return {
      channel: ch,
      band: '2.4 GHz',
      score,
      overlappingAps: count,
      reason: count === 0 ? 'Channel bersih tanpa interferensi.' : `${count} AP terdeteksi berdekatan/overlap.`,
    };
  });

  const candidate5 = [36, 40, 44, 48, 149, 153, 157, 161];
  const scores5: ChannelRecommendation[] = candidate5.map((ch) => {
    let penalty = 0;
    let count = 0;
    for (const n of nets5) {
      const dist = Math.abs((n.channel || 0) - ch);
      if (dist === 0) {
        count++;
        penalty += Math.max(0.25, (n.rssi + 100) / 70) * 36;
      } else if (dist <= 4) {
        penalty += Math.max(0.1, (n.rssi + 100) / 70) * 14;
      }
    }
    const score = Math.max(0, Math.min(100, Math.round(100 - penalty)));
    return {
      channel: ch,
      band: '5 GHz',
      score,
      overlappingAps: count,
      reason: count === 0 ? 'Channel non-DFS bebas kepadatan.' : `${count} AP menggunakan channel ini.`,
    };
  });

  const best24 = [...scores24].sort((a, b) => b.score - a.score)[0];
  const best5 = [...scores5].sort((a, b) => b.score - a.score)[0];
  return { best24, best5, scores24, scores5 };
}

export function getWifiSecurityGrade(security: string): { label: string; color: string; score: number } {
  const s = (security || '').toUpperCase();
  if (s.includes('WPA3')) return { label: 'WPA3 (Sangat Aman)', color: 'var(--good)', score: 100 };
  if (s.includes('WPA2')) return { label: 'WPA2 (Aman)', color: '#84cc16', score: 80 };
  if (s.includes('WPA')) return { label: 'WPA (Lemah)', color: 'var(--warn)', score: 45 };
  if (s.includes('WEP')) return { label: 'WEP (Rentan)', color: 'var(--bad)', score: 15 };
  if (s.includes('OPEN') || s.includes('NONE') || !s.replace(/\[ESS\]/g, '').trim()) {
    return { label: 'Terbuka (Tanpa Sandi)', color: 'var(--bad)', score: 10 };
  }
  return { label: security, color: 'var(--muted)', score: 50 };
}
