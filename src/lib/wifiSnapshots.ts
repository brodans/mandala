/**
 * Wi-Fi scan snapshots (full network lists) with legacy migration,
 * import/export and comparison against the latest live scan.
 */
import type { WifiNetwork } from '../types';
import { freqBand, securityAudit } from './wifiAnalysis';

export const WIFI_SNAPSHOT_KEY = 'mandala_wifi_snaps';

export interface WifiSnapshotSummary {
  count: number;
  bestSsid: string;
  bestRssi: number;
  open: number;
  bands: { '2.4': number; '5': number; '6': number };
}

export interface WifiSnapshot {
  id: string;
  ts: number;
  label: string;
  networks: WifiNetwork[];
  summary: WifiSnapshotSummary;
  legacy?: boolean;
}

function makeId(): string {
  return `snap_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function normalizeNetwork(raw: unknown): WifiNetwork | null {
  if (!raw || typeof raw !== 'object') return null;
  const n = raw as Partial<WifiNetwork>;
  const frequency = Number(n.frequency) || 0;
  const rssi = Number.isFinite(Number(n.rssi)) ? Math.round(Number(n.rssi)) : -127;
  const out: WifiNetwork = {
    ssid: String(n.ssid ?? ''),
    bssid: String(n.bssid ?? ''),
    rssi,
    frequency,
    channel: Number.isFinite(Number(n.channel)) ? Math.round(Number(n.channel)) : 0,
    security: String(n.security ?? ''),
  };
  if (typeof n.bandwidth === 'string' && n.bandwidth) out.bandwidth = n.bandwidth;
  return out;
}

export function snapshotSummary(networks: WifiNetwork[]): WifiSnapshotSummary {
  const bands = { '2.4': 0, '5': 0, '6': 0 };
  let best: WifiNetwork | null = null;
  let open = 0;
  for (const n of networks || []) {
    const b = freqBand(n.frequency);
    if (b === '2.4' || b === '5' || b === '6') bands[b] += 1;
    if (!best || n.rssi > best.rssi) best = n;
    if (securityAudit(n.security).score === 0) open += 1;
  }
  return {
    count: (networks || []).length,
    bestSsid: best?.ssid || best?.bssid || '-',
    bestRssi: best?.rssi ?? -127,
    open,
    bands,
  };
}

export function createSnapshot(networks: WifiNetwork[], label?: string, ts = Date.now()): WifiSnapshot {
  const clean = (networks || []).map(normalizeNetwork).filter((n): n is WifiNetwork => !!n);
  const lbl = (label || '').trim() || `Scan ${new Date(ts).toLocaleString('id-ID')}`;
  return { id: makeId(), ts, label: lbl, networks: clean, summary: snapshotSummary(clean) };
}

/** Normalize persisted/imported snapshots, upgrading legacy metadata-only entries. */
export function normalizeSnapshots(raw: unknown): WifiSnapshot[] {
  if (!Array.isArray(raw)) return [];
  const out: WifiSnapshot[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const it = item as Partial<WifiSnapshot> & { count?: number; best?: string; bestRssi?: number };
    const ts = Number(it.ts) || Date.now();
    const label = typeof it.label === 'string' && it.label.trim() ? it.label.trim() : `Scan ${new Date(ts).toLocaleString('id-ID')}`;
    let id = typeof it.id === 'string' && it.id ? it.id : makeId();
    if (seen.has(id)) id = makeId();
    seen.add(id);
    if (Array.isArray(it.networks)) {
      const networks = it.networks.map(normalizeNetwork).filter((n): n is WifiNetwork => !!n);
      out.push({ id, ts, label, networks, summary: snapshotSummary(networks) });
    } else if (it.count != null || it.best || it.bestRssi != null) {
      // Legacy v1 metadata-only snapshot: keep it visible/migratable but mark legacy.
      const summary: WifiSnapshotSummary = {
        count: Number(it.count) || 0,
        bestSsid: String(it.best || '-'),
        bestRssi: Number.isFinite(Number(it.bestRssi)) ? Number(it.bestRssi) : -127,
        open: 0,
        bands: { '2.4': 0, '5': 0, '6': 0 },
      };
      out.push({ id, ts, label, networks: [], summary, legacy: true });
    }
  }
  out.sort((a, b) => b.ts - a.ts);
  return out.slice(0, 30);
}

export function buildSnapshotExport(snapshots: WifiSnapshot[]): Record<string, unknown> {
  return {
    app: 'mandala-wifi-analyzer',
    version: 2,
    exportedAt: new Date().toISOString(),
    snapshots,
  };
}

export function parseSnapshotBundle(text: string): WifiSnapshot[] {
  let parsed: any;
  try {
    parsed = JSON.parse(text);
  } catch (e: any) {
    throw new Error('File snapshot bukan JSON valid: ' + (e?.message || e));
  }
  const raw = Array.isArray(parsed) ? parsed : parsed?.snapshots;
  const incoming = normalizeSnapshots(raw);
  if (!incoming.length) throw new Error('Tidak ada snapshot valid di file ini.');
  return incoming;
}

export interface SnapshotDiffEntry {
  ssid: string;
  bssid: string;
  beforeRssi?: number;
  afterRssi?: number;
  delta?: number;
  beforeChannel?: number;
  afterChannel?: number;
}

export interface SnapshotDiff {
  added: WifiNetwork[];
  removed: WifiNetwork[];
  changed: SnapshotDiffEntry[];
}

function netKey(n: WifiNetwork): string {
  const b = (n.bssid || '').trim().toLowerCase();
  return b && b !== '00:00:00:00:00:00' ? b : `${n.ssid}|${n.frequency}`;
}

/** Compare an older snapshot's networks against the latest live scan. */
export function compareNetworks(before: WifiNetwork[], after: WifiNetwork[]): SnapshotDiff {
  const prev = new Map<string, WifiNetwork>();
  for (const n of before || []) prev.set(netKey(n), n);
  const cur = new Map<string, WifiNetwork>();
  for (const n of after || []) cur.set(netKey(n), n);
  const added: WifiNetwork[] = [];
  const removed: WifiNetwork[] = [];
  const changed: SnapshotDiffEntry[] = [];
  for (const [k, n] of cur) if (!prev.has(k)) added.push(n);
  for (const [k, p] of prev) {
    const c = cur.get(k);
    if (!c) { removed.push(p); continue; }
    const delta = c.rssi - p.rssi;
    const channelMoved = (c.channel || 0) !== (p.channel || 0) || c.frequency !== p.frequency;
    if (channelMoved || Math.abs(delta) >= 3) {
      changed.push({
        ssid: c.ssid || p.ssid || '(hidden)',
        bssid: c.bssid || p.bssid,
        beforeRssi: p.rssi,
        afterRssi: c.rssi,
        delta,
        beforeChannel: p.channel,
        afterChannel: c.channel,
      });
    }
  }
  added.sort((a, b) => b.rssi - a.rssi);
  removed.sort((a, b) => b.rssi - a.rssi);
  changed.sort((a, b) => Math.abs(b.delta || 0) - Math.abs(a.delta || 0));
  return { added, removed, changed };
}
