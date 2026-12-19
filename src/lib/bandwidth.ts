export interface TransferTimeResult {
  seconds: number;
  formatted: string;
  effectiveMbps: number;
}

export function formatDurationLong(totalSec: number): string {
  if (!Number.isFinite(totalSec) || totalSec <= 0) return '0 detik';
  const s = Math.ceil(totalSec);
  const days = Math.floor(s / 86400);
  const hrs = Math.floor((s % 86400) / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const parts: string[] = [];
  if (days) parts.push(`${days}h`);
  if (hrs) parts.push(`${hrs}j`);
  if (mins) parts.push(`${mins}m`);
  if (secs || parts.length === 0) parts.push(`${secs}d`);
  return parts.join(' ');
}

export function calculateTransferTime(fileSizeValue: number, fileUnit: 'MB' | 'GB' | 'TB', speedMbps: number, overheadPct = 8): TransferTimeResult {
  const bytes =
    fileUnit === 'TB' ? fileSizeValue * 1024 * 1024 * 1024 * 1024 :
    fileUnit === 'GB' ? fileSizeValue * 1024 * 1024 * 1024 :
    fileSizeValue * 1024 * 1024;
  const effectiveMbps = Math.max(0.01, speedMbps * (1 - Math.max(0, Math.min(50, overheadPct)) / 100));
  const seconds = (bytes * 8) / (effectiveMbps * 1_000_000);
  return {
    seconds,
    formatted: formatDurationLong(seconds),
    effectiveMbps: Number(effectiveMbps.toFixed(2)),
  };
}

export interface StreamingProfile {
  name: string;
  bitrateMbps: number;
  gbPerHour: number;
  recommendedConn: string;
}

export const STREAMING_PROFILES: StreamingProfile[] = [
  { name: 'Audio Streaming (Normal)', bitrateMbps: 0.16, gbPerHour: 0.07, recommendedConn: '2G/3G+' },
  { name: 'Audio Lossless (Hi-Res)', bitrateMbps: 1.4, gbPerHour: 0.63, recommendedConn: '4G LTE' },
  { name: 'Video Call HD (720p)', bitrateMbps: 2.5, gbPerHour: 1.13, recommendedConn: '4G LTE' },
  { name: 'Streaming 720p HD', bitrateMbps: 3.5, gbPerHour: 1.58, recommendedConn: '4G LTE' },
  { name: 'Streaming 1080p Full HD', bitrateMbps: 6.0, gbPerHour: 2.7, recommendedConn: '4G+ / Wi-Fi' },
  { name: 'Streaming 1440p QHD', bitrateMbps: 12.0, gbPerHour: 5.4, recommendedConn: 'Wi-Fi / 5G' },
  { name: 'Streaming 4K UHD HDR', bitrateMbps: 25.0, gbPerHour: 11.25, recommendedConn: 'Wi-Fi Fiber / 5G' },
  { name: 'Cloud Gaming 1080p 60fps', bitrateMbps: 35.0, gbPerHour: 15.75, recommendedConn: 'Wi-Fi 5GHz / 5G' },
  { name: 'Online Game (MOBA/FPS)', bitrateMbps: 0.35, gbPerHour: 0.16, recommendedConn: 'Ping < 40 ms' },
];

export interface SpeedUnits {
  bps: number;
  kbps: number;
  mbps: number;
  gbps: number;
  bytesPerSec: number;
  kbPerSec: number;
  mbPerSec: number;
}

export function convertSpeedFromMbps(mbps: number): SpeedUnits {
  const safe = Math.max(0, mbps);
  const bps = safe * 1_000_000;
  return {
    bps,
    kbps: safe * 1_000,
    mbps: safe,
    gbps: safe / 1_000,
    bytesPerSec: bps / 8,
    kbPerSec: bps / 8 / 1024,
    mbPerSec: bps / 8 / (1024 * 1024),
  };
}

export function calculateMss(mtu: number, ipv6 = false, vpnOverheadBytes = 0): { mss: number; payloadEfficiencyPct: number } {
  const ipHeader = ipv6 ? 40 : 20;
  const tcpHeader = 20;
  const mss = Math.max(0, mtu - ipHeader - tcpHeader - vpnOverheadBytes);
  const eff = mtu > 0 ? (mss / mtu) * 100 : 0;
  return { mss, payloadEfficiencyPct: Number(eff.toFixed(1)) };
}
