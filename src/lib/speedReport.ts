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
    ...(typeof state.loadedPingMs === 'number'
      ? [`Loaded Ping (saat download): ${state.loadedPingMs.toFixed(0)} ms (${classifyBufferbloat(state.pingMs, state.loadedPingMs).label})`]
      : []),
  ].join('\n');
}

export function formatHistoryCsv(history: SpeedHistoryEntry[]): string {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const header = ['timestamp', 'iso', 'server', 'ping_ms', 'jitter_ms', 'packet_loss_pct', 'download_mbps', 'upload_mbps', 'loaded_ping_ms'];
  const lines = (history || []).map((h) => [
    h.ts,
    new Date(h.ts).toISOString(),
    h.serverName,
    h.pingMs.toFixed(1),
    h.jitterMs.toFixed(1),
    h.packetLoss.toFixed(2),
    h.downloadMbps.toFixed(2),
    h.uploadMbps.toFixed(2),
    typeof h.loadedPingMs === 'number' ? h.loadedPingMs.toFixed(1) : '',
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

/** Grade bufferbloat from idle ping vs latency under download load. */
export function classifyBufferbloat(idlePingMs: number, loadedPingMs: number): { label: string; tone: string; deltaMs: number; note: string } {
  const deltaMs = Math.max(0, Math.round(loadedPingMs - idlePingMs));
  if (deltaMs < 5) return { label: 'A (Sangat Baik)', tone: 'var(--good)', deltaMs, note: 'Latency hampir tidak naik saat download penuh.' };
  if (deltaMs < 30) return { label: 'B (Baik)', tone: '#84cc16', deltaMs, note: 'Kenaikan latency ringan saat bandwidth terpakai penuh.' };
  if (deltaMs < 100) return { label: 'C (Cukup)', tone: 'var(--warn)', deltaMs, note: 'Terasa lag saat download berat / bufferbloat sedang.' };
  return { label: 'D (Buruk)', tone: 'var(--bad)', deltaMs, note: 'Bufferbloat tinggi; aktifkan SQM/QoS di router bila tersedia.' };
}
