export function formatSpeed(bytesPerSec: number): string {
  if (bytesPerSec < 1024) return `${bytesPerSec.toFixed(0)} B/s`;
  if (bytesPerSec < 1024 * 1024) return `${(bytesPerSec / 1024).toFixed(1)} KB/s`;
  return `${(bytesPerSec / (1024 * 1024)).toFixed(2)} MB/s`;
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), sizes.length - 1);
  return `${(bytes / Math.pow(k, i)).toFixed(i === 0 ? 0 : 2)} ${sizes[i]}`;
}

export function clamp(n: number, min: number, max: number) { return Math.max(min, Math.min(max, n)); }

export function dbmToPercent(dbm: number, isWifi = false): number {
  if (isWifi) return clamp(Math.round(((dbm - -100) / (-30 - -100)) * 100), 0, 100);
  return clamp(Math.round(((dbm - -113) / (-51 - -113)) * 100), 0, 100);
}

export function dbmLevel(dbm: number): { label: string; color: string } {
  if (dbm >= -80) return { label: 'Sangat Baik', color: '#22c55e' };
  if (dbm >= -95) return { label: 'Baik', color: '#84cc16' };
  if (dbm >= -105) return { label: 'Sedang', color: '#f59e0b' };
  if (dbm >= -115) return { label: 'Buruk', color: '#f97316' };
  return { label: 'Sangat Buruk', color: '#ef4444' };
}

export function wifiChannel(freq: number): number {
  if (freq <= 0) return 0;
  if (freq === 2484) return 14;
  if (freq < 2484) return Math.round((freq - 2407) / 5);
  if (freq >= 4910 && freq <= 4980) return Math.round((freq - 4000) / 5);
  if (freq <= 5895) return Math.round((freq - 5000) / 5);
  if (freq >= 5925) return Math.round((freq - 5950) / 5);
  return 0;
}

export function timeAgo(ts: number): string {
  const diff = Date.now() - ts;
  const s = Math.floor(diff / 1000);
  if (s < 60) return `${s}d lalu`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m lalu`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}j lalu`;
  return new Date(ts).toLocaleString('id-ID');
}

export function uid(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}
