import type { SpeedTestState } from '../types';
import type { SpeedHistoryEntry } from './speedHistory';

function fmtDate(ts: number): string {
  try { return new Date(ts).toLocaleString('id-ID'); } catch { return new Date(ts).toISOString(); }
}

export function formatSpeedSummary(state: SpeedTestState, ts = Date.now()): string {
  return [
    'MANDALA Speed Test',
    `Waktu: ${fmtDate(ts)}`,
    `Server: ${state.serverName || '-'}`,
    `Ping: ${state.pingMs.toFixed(0)} ms (jitter ${state.jitterMs.toFixed(0)} ms)`,
    `Packet Loss: ${state.packetLoss.toFixed(1)}%`,
    `Download: ${state.downloadMbps.toFixed(2)} Mbps`,
    `Upload: ${state.uploadMbps.toFixed(2)} Mbps`,
  ].join('\n');
}

export function formatHistoryCsv(history: SpeedHistoryEntry[]): string {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const header = ['timestamp', 'iso', 'server', 'ping_ms', 'jitter_ms', 'packet_loss_pct', 'download_mbps', 'upload_mbps'];
  const lines = (history || []).map((h) => [
    h.ts,
    new Date(h.ts).toISOString(),
    h.serverName,
    h.pingMs.toFixed(1),
    h.jitterMs.toFixed(1),
    h.packetLoss.toFixed(2),
    h.downloadMbps.toFixed(2),
    h.uploadMbps.toFixed(2),
  ].map(esc).join(','));
  return [header.join(','), ...lines].join('\n');
}

/** Classify a completed result using common broadband use-case thresholds. */
export function classifySpeed(downloadMbps: number, uploadMbps: number, pingMs: number): { label: string; tone: string; note: string } {
  if (downloadMbps >= 100 && uploadMbps >= 20 && pingMs <= 40) {
    return { label: 'Sangat Baik', tone: 'var(--good)', note: 'Cocok untuk 4K streaming, gaming online, dan kerja remote.' };
  }
  if (downloadMbps >= 25 && uploadMbps >= 5 && pingMs <= 80) {
    return { label: 'Baik', tone: '#84cc16', note: 'Cocok untuk HD streaming, video call, dan browsing berat.' };
  }
  if (downloadMbps >= 5 && pingMs <= 150) {
    return { label: 'Cukup', tone: 'var(--warn)', note: 'Cukup untuk browsing dan streaming SD, video call bisa terbatas.' };
  }
  return { label: 'Lemah', tone: 'var(--bad)', note: 'Koneksi lambat atau latensi tinggi; coba ganti server/jaringan.' };
}
