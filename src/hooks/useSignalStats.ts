import { useEffect, useRef, useState } from 'react';
import type { SignalInfo } from '../types';

export interface SignalSessionStats {
  samples: number;
  minDbm: number;
  maxDbm: number;
  avgDbm: number;
  wifiMin: number;
  wifiMax: number;
  wifiAvg: number;
  stabilityPct: number;
}

export function useSignalStats(signal: SignalInfo): SignalSessionStats {
  const cellSamples = useRef<number[]>([]);
  const wifiSamples = useRef<number[]>([]);
  const [stats, setStats] = useState<SignalSessionStats>({
    samples: 0, minDbm: 0, maxDbm: 0, avgDbm: 0, wifiMin: 0, wifiMax: 0, wifiAvg: 0, stabilityPct: 100,
  });

  useEffect(() => {
    if (signal.dbm < -150 || signal.dbm > 0) return;
    cellSamples.current.push(signal.dbm);
    if (cellSamples.current.length > 120) cellSamples.current.shift();

    if (signal.isWifiConnected && signal.wifiDbm > -120 && signal.wifiDbm < 0) {
      wifiSamples.current.push(signal.wifiDbm);
      if (wifiSamples.current.length > 120) wifiSamples.current.shift();
    }

    const cs = cellSamples.current;
    const ws = wifiSamples.current;
    const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
    const cAvg = avg(cs);
    const variance = cs.length ? cs.reduce((acc, v) => acc + Math.pow(v - cAvg, 2), 0) / cs.length : 0;
    const std = Math.sqrt(variance);
    const stabilityPct = Math.max(0, Math.min(100, Math.round(100 - std * 4.5)));

    setStats({
      samples: cs.length,
      minDbm: cs.length ? Math.min(...cs) : signal.dbm,
      maxDbm: cs.length ? Math.max(...cs) : signal.dbm,
      avgDbm: Math.round(cAvg),
      wifiMin: ws.length ? Math.min(...ws) : signal.wifiDbm,
      wifiMax: ws.length ? Math.max(...ws) : signal.wifiDbm,
      wifiAvg: ws.length ? Math.round(avg(ws)) : signal.wifiDbm,
      stabilityPct,
    });
  }, [signal.dbm, signal.wifiDbm, signal.isWifiConnected]);

  return stats;
}
