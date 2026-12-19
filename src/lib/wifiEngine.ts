/**
 * Wi-Fi native engine bridge.
 *
 * Uses the Rust command `analyze_wifi_channels` when running inside Tauri and
 * falls back to the identical TypeScript implementation in the browser.
 */
import { invoke } from '@tauri-apps/api/core';
import { computeChannelRatings, type ApInput, type ChannelRating } from './wifiAnalysis';

export function isTauriRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  return '__TAURI_INTERNALS__' in (window as any) || '__TAURI__' in (window as any);
}

export async function analyzeChannels(aps: ApInput[]): Promise<{ ratings: ChannelRating[]; native: boolean }> {
  if (isTauriRuntime()) {
    try {
      const raw = await invoke<any[]>('analyze_wifi_channels', { aps });
      if (Array.isArray(raw)) {
        const ratings: ChannelRating[] = raw.map((r) => ({
          band: String(r?.band ?? ''),
          channel: Number(r?.channel ?? 0),
          score: Number(r?.score ?? 0),
          aps: Number(r?.aps ?? 0),
          maxRssi: Number(r?.max_rssi ?? r?.maxRssi ?? -127),
        }));
        return { ratings, native: true };
      }
    } catch {
      // Fall through to the local engine.
    }
  }
  return { ratings: computeChannelRatings(aps), native: false };
}
