import type { SpeedHistoryEntry } from './speedHistory';

export interface SpeedStats {
  count: number;
  dlAvg: number;
  dlMax: number;
  dlMin: number;
  dlMedian: number;
  dlP95: number;
  ulAvg: number;
  ulMax: number;
  ulMin: number;
  pingAvg: number;
  pingMin: number;
  pingMax: number;
  jitterAvg: number;
  /** Average loaded latency while download saturated the link (ms), when samples exist. */
  loadedPingAvg: number | null;
  /** Average bufferbloat delta (loaded-idle ping), ms. */
  bufferbloatAvg: number | null;
  grade: 'A+' | 'A' | 'B' | 'C' | 'D';
  gradeColor: string;
  consistencyPct: number;
}

function median(sorted: number[]): number {
  if (!sorted.length) return 0;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

export function computeSpeedAnalytics(history: SpeedHistoryEntry[]): SpeedStats | null {
  if (!history.length) return null;
  const dls = history.map((h) => h.downloadMbps || 0).sort((a, b) => a - b);
  const uls = history.map((h) => h.uploadMbps || 0).sort((a, b) => a - b);
  const pings = history.map((h) => h.pingMs || 0).sort((a, b) => a - b);
  const jitters = history.map((h) => h.jitterMs || 0);

  const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / Math.max(1, arr.length);
  const dlAvg = avg(dls);
  const ulAvg = avg(uls);
  const pingAvg = avg(pings);
  const jitterAvg = avg(jitters);

  const variance = dls.reduce((acc, v) => acc + Math.pow(v - dlAvg, 2), 0) / dls.length;
  const stdDev = Math.sqrt(variance);
  const cv = dlAvg > 0 ? stdDev / dlAvg : 1;
  const consistencyPct = Math.max(0, Math.min(100, Math.round((1 - Math.min(1, cv)) * 100)));

  let grade: SpeedStats['grade'] = 'D';
  let gradeColor = 'var(--bad)';
  if (dlAvg >= 50 && pingAvg <= 35 && jitterAvg <= 15) { grade = 'A+'; gradeColor = 'var(--good)'; }
  else if (dlAvg >= 25 && pingAvg <= 55) { grade = 'A'; gradeColor = 'var(--good)'; }
  else if (dlAvg >= 12 && pingAvg <= 90) { grade = 'B'; gradeColor = '#84cc16'; }
  else if (dlAvg >= 5) { grade = 'C'; gradeColor = 'var(--warn)'; }

  const loadedSamples = history
    .filter((h) => typeof h.loadedPingMs === 'number' && Number.isFinite(h.loadedPingMs))
    .map((h) => ({ loaded: h.loadedPingMs as number, idle: h.pingMs || 0 }));
  const loadedPingAvg = loadedSamples.length ? loadedSamples.reduce((a, b) => a + b.loaded, 0) / loadedSamples.length : null;
  const bufferbloatAvg = loadedSamples.length ? loadedSamples.reduce((a, b) => a + Math.max(0, b.loaded - b.idle), 0) / loadedSamples.length : null;

  return {
    count: history.length,
    dlAvg: Number(dlAvg.toFixed(1)),
    dlMax: Number(dls[dls.length - 1].toFixed(1)),
    dlMin: Number(dls[0].toFixed(1)),
    dlMedian: Number(median(dls).toFixed(1)),
    dlP95: Number(percentile(dls, 95).toFixed(1)),
    ulAvg: Number(ulAvg.toFixed(1)),
    ulMax: Number(uls[uls.length - 1].toFixed(1)),
    ulMin: Number(uls[0].toFixed(1)),
    pingAvg: Math.round(pingAvg),
    pingMin: Math.round(pings[0]),
    pingMax: Math.round(pings[pings.length - 1]),
    jitterAvg: Math.round(jitterAvg),
    loadedPingAvg: loadedPingAvg == null ? null : Math.round(loadedPingAvg),
    bufferbloatAvg: bufferbloatAvg == null ? null : Math.round(bufferbloatAvg),
    grade,
    gradeColor,
    consistencyPct,
  };
}

export interface ActivityScore {
  id: string;
  label: string;
  status: 'Optimal' | 'Baik' | 'Cukup' | 'Kurang';
  color: string;
  requirement: string;
}

export function evaluateActivitySuitability(dlMbps: number, ulMbps: number, pingMs: number): ActivityScore[] {
  const score = (ok: boolean, good: boolean, mid: boolean): { status: ActivityScore['status']; color: string } => {
    if (ok) return { status: 'Optimal', color: 'var(--good)' };
    if (good) return { status: 'Baik', color: '#84cc16' };
    if (mid) return { status: 'Cukup', color: 'var(--warn)' };
    return { status: 'Kurang', color: 'var(--bad)' };
  };

  return [
    {
      id: 'gaming',
      label: 'Gaming Kompetitif',
      requirement: 'Ping < 35 ms, DL ≥ 5 Mbps',
      ...score(pingMs > 0 && pingMs <= 30 && dlMbps >= 5, pingMs > 0 && pingMs <= 55 && dlMbps >= 3, pingMs <= 90 && dlMbps >= 1),
    },
    {
      id: 'stream4k',
      label: 'Streaming 4K UHD',
      requirement: 'DL ≥ 25 Mbps',
      ...score(dlMbps >= 30, dlMbps >= 20, dlMbps >= 12),
    },
    {
      id: 'stream1080',
      label: 'Streaming 1080p HD',
      requirement: 'DL ≥ 6 Mbps',
      ...score(dlMbps >= 10, dlMbps >= 6, dlMbps >= 3.5),
    },
    {
      id: 'videocall',
      label: 'Video Call HD / Zoom',
      requirement: 'DL/UL ≥ 3 Mbps, Ping < 80 ms',
      ...score(dlMbps >= 5 && ulMbps >= 4 && pingMs <= 60, dlMbps >= 3 && ulMbps >= 2.5, dlMbps >= 1.5 && ulMbps >= 1),
    },
    {
      id: 'backup',
      label: 'Upload / Cloud Backup',
      requirement: 'UL ≥ 10 Mbps',
      ...score(ulMbps >= 20, ulMbps >= 10, ulMbps >= 3),
    },
    {
      id: 'browsing',
      label: 'Browsing & Pesan',
      requirement: 'DL ≥ 1 Mbps',
      ...score(dlMbps >= 5, dlMbps >= 2, dlMbps >= 0.5),
    },
  ];
}
