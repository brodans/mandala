import { store } from './storage';
import type { SpeedTestState } from '../types';

export interface SpeedHistoryEntry {
  id: string;
  ts: number;
  pingMs: number;
  jitterMs: number;
  packetLoss: number;
  downloadMbps: number;
  uploadMbps: number;
  serverName: string;
  loadedPingMs?: number;
}

const HISTORY_KEY = 'speed_history_v1';

export function getSpeedHistory(): SpeedHistoryEntry[] {
  return store.get<SpeedHistoryEntry[]>(HISTORY_KEY, []);
}

export function addSpeedHistory(state: SpeedTestState): SpeedHistoryEntry[] {
  if (state.phase !== 'complete') return getSpeedHistory();
  const entry: SpeedHistoryEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    ts: Date.now(),
    pingMs: state.pingMs,
    jitterMs: state.jitterMs,
    packetLoss: state.packetLoss,
    downloadMbps: state.downloadMbps,
    uploadMbps: state.uploadMbps,
    serverName: state.serverName || '-',
    ...(typeof state.loadedPingMs === 'number' && Number.isFinite(state.loadedPingMs) ? { loadedPingMs: state.loadedPingMs } : {}),
  };
  const next = [entry, ...getSpeedHistory()].slice(0, 20);
  store.set(HISTORY_KEY, next);
  return next;
}

export function clearSpeedHistory() {
  store.set(HISTORY_KEY, []);
}
