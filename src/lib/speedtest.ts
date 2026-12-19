import type { SpeedTestConfig, SpeedTestServer, SpeedTestState } from '../types';

export const defaultServers: SpeedTestServer[] = [
  {
    id: 'auto',
    name: 'Auto (Terdekat)',
    location: 'Ping semua server, pilih tercepat',
    host: 'speed.cloudflare.com',
    downloadUrl: 'https://speed.cloudflare.com/__down?bytes=50000000',
    uploadUrl: 'https://speed.cloudflare.com/__up',
  },
  {
    id: 'cloudflare',
    name: 'Cloudflare Speed',
    location: 'Anycast (Edge terdekat)',
    host: 'speed.cloudflare.com',
    downloadUrl: 'https://speed.cloudflare.com/__down?bytes=50000000',
    uploadUrl: 'https://speed.cloudflare.com/__up',
  },
];

export const defaultConfig: SpeedTestConfig = {
  downloadDurationSec: 10,
  uploadDurationSec: 8,
  downloadThreads: 4,
  uploadThreads: 2,
  pingCount: 10,
};

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/** Clamp persisted/imported test configuration into safe bounds. */
export function normalizeSpeedConfig(raw: unknown): SpeedTestConfig {
  const c = (raw && typeof raw === 'object' ? raw : {}) as Partial<SpeedTestConfig>;
  return {
    downloadDurationSec: clampInt(c.downloadDurationSec, 5, 30, defaultConfig.downloadDurationSec),
    uploadDurationSec: clampInt(c.uploadDurationSec, 5, 30, defaultConfig.uploadDurationSec),
    downloadThreads: clampInt(c.downloadThreads, 1, 8, defaultConfig.downloadThreads),
    uploadThreads: clampInt(c.uploadThreads, 1, 6, defaultConfig.uploadThreads),
    pingCount: clampInt(c.pingCount, 4, 20, defaultConfig.pingCount),
  };
}

/** Build a validated custom server from user input. */
export function createCustomServer(input: { name: string; downloadUrl: string; uploadUrl: string }): SpeedTestServer {
  const name = (input.name || '').trim();
  const downloadUrl = (input.downloadUrl || '').trim();
  const uploadUrl = (input.uploadUrl || '').trim();
  if (!name) throw new Error('Nama server wajib diisi.');
  const check = (label: string, value: string) => {
    let u: URL;
    try {
      u = new URL(value);
    } catch {
      throw new Error(`${label} harus URL http(s) yang valid.`);
    }
    if (!/^https?:$/.test(u.protocol)) throw new Error(`${label} harus memakai http atau https.`);
    return u;
  };
  const dl = check('Download URL', downloadUrl);
  check('Upload URL', uploadUrl);
  return {
    id: `custom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    location: dl.hostname,
    host: dl.hostname,
    downloadUrl,
    uploadUrl,
    custom: true,
  };
}

/** Validate imported/restored custom server list. */
export function normalizeCustomServers(raw: unknown): SpeedTestServer[] {
  if (!Array.isArray(raw)) return [];
  const out: SpeedTestServer[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const it = item as Partial<SpeedTestServer>;
    try {
      const s = createCustomServer({ name: String(it.name || ''), downloadUrl: String(it.downloadUrl || ''), uploadUrl: String(it.uploadUrl || '') });
      out.push({ ...s, id: typeof it.id === 'string' && it.id.trim() ? it.id : s.id });
    } catch {
      // skip invalid entries
    }
  }
  return out.slice(0, 20);
}

export interface ServerPingResult {
  serverId: string;
  pingMs: number | null;
  jitterMs: number | null;
}

type Listener = (s: SpeedTestState) => void;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function jitter(values: number[]): number {
  if (values.length < 2) return 0;
  let sum = 0;
  for (let i = 1; i < values.length; i++) sum += Math.abs(values[i] - values[i - 1]);
  return Math.round(sum / (values.length - 1));
}

function average(values: number[]): number | undefined {
  if (!values.length) return undefined;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/** Ping a server host via its HTTPS trace endpoint with timeout + abort support. */
async function pingOnce(host: string, signal: AbortSignal, timeoutMs = 4000): Promise<number | null> {
  const ctrl = new AbortController();
  const onAbort = () => ctrl.abort();
  if (signal.aborted) throw new DOMException('aborted', 'AbortError');
  signal.addEventListener('abort', onAbort, { once: true });
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const t0 = performance.now();
  try {
    await fetch(`https://${host}/cdn-cgi/trace?_=${Date.now()}-${Math.random()}`, { signal: ctrl.signal, cache: 'no-store', mode: 'cors' });
    return performance.now() - t0;
  } catch (e: any) {
    if (signal.aborted) throw new DOMException('aborted', 'AbortError');
    if (e?.name === 'AbortError') return null;
    return null;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', onAbort);
  }
}

export class SpeedTestEngine {
  private abort: AbortController | null = null;

  stop() { this.abort?.abort(); this.abort = null; }

  /** Measure latency/jitter for each selectable (non-auto) server. */
  async pingServers(servers: SpeedTestServer[], onResult?: (result: ServerPingResult) => void): Promise<ServerPingResult[]> {
    const results: ServerPingResult[] = [];
    const ctrl = new AbortController();
    for (const server of servers) {
      if (server.id === 'auto' || !server.host) continue;
      const samples: number[] = [];
      for (let i = 0; i < 2; i++) {
        try {
          const p = await pingOnce(server.host, ctrl.signal, 3000);
          if (p != null) samples.push(p);
        } catch {
          break;
        }
      }
      const result: ServerPingResult = {
        serverId: server.id,
        pingMs: samples.length ? Math.round(samples.reduce((a, b) => a + b, 0) / samples.length) : null,
        jitterMs: samples.length >= 2 ? jitter(samples) : null,
      };
      results.push(result);
      onResult?.(result);
    }
    return results;
  }

  private async pickBestServer(signal: AbortSignal, onUpdate: Listener, base: SpeedTestState, servers: SpeedTestServer[]): Promise<SpeedTestServer> {
    const candidates = servers.filter((s) => s.id !== 'auto' && s.host);
    if (!candidates.length) return servers[0];
    let best: SpeedTestServer = candidates[0];
    let bestPing = Infinity;
    for (let i = 0; i < candidates.length; i++) {
      if (signal.aborted) throw new DOMException('aborted', 'AbortError');
      const c = candidates[i];
      const samples: number[] = [];
      for (let k = 0; k < 2; k++) {
        const p = await pingOnce(c.host, signal);
        if (p != null) samples.push(p);
      }
      const avg = samples.length ? samples.reduce((a, b) => a + b, 0) / samples.length : Infinity;
      if (avg < bestPing) { bestPing = avg; best = c; }
      onUpdate({
        ...base,
        phase: 'ping',
        progress: ((i + 1) / (candidates.length + 1)) * 0.4,
        serverName: `Auto: ${best.name} (${isFinite(bestPing) ? Math.round(bestPing) + ' ms' : '...'})`,
      });
    }
    return best;
  }

  async run(requested: SpeedTestServer, onUpdate: Listener, servers: SpeedTestServer[] = defaultServers, rawConfig: SpeedTestConfig = defaultConfig) {
    this.stop();
    this.abort = new AbortController();
    const signal = this.abort.signal;
    const emit = (s: SpeedTestState) => onUpdate(s);
    const cfg = normalizeSpeedConfig(rawConfig);

    let server = requested;
    const base: SpeedTestState = {
      phase: 'ping', progress: 0, pingMs: 0, jitterMs: 0, packetLoss: 0,
      downloadMbps: 0, uploadMbps: 0, currentSpeedMbps: 0, serverName: requested.name,
    };
    try {
      emit({ ...base, serverName: requested.id === 'auto' ? 'Mencari server terdekat...' : requested.name });

      if (requested.id === 'auto') {
        server = await this.pickBestServer(signal, onUpdate, base, servers);
      }
      const serverLabel = requested.id === 'auto' ? `Auto (${server.name})` : server.name;

      // --- Ping / jitter / loss ---
      const pings: number[] = [];
      let failed = 0;
      const iterations = cfg.pingCount;
      for (let i = 1; i <= iterations; i++) {
        if (signal.aborted) throw new DOMException('aborted', 'AbortError');
        try {
          const p = await pingOnce(server.host, signal);
          if (p == null) failed++;
          else pings.push(p);
        } catch (e: any) {
          if (e?.name === 'AbortError') throw e;
          failed++;
        }
        const avg = pings.length ? pings.reduce((a, b) => a + b, 0) / pings.length : 0;
        emit({ ...base, phase: 'ping', progress: (i / iterations) * 0.15, pingMs: avg, jitterMs: jitter(pings), packetLoss: (failed / i) * 100, serverName: serverLabel });
        if (i < iterations) await sleep(80);
      }
      const finalPing = pings.length ? pings.reduce((a, b) => a + b, 0) / pings.length : 0;
      const finalJitter = jitter(pings);
      const finalLoss = (failed / iterations) * 100;

      // --- Download (multi-stream) + loaded latency probe ---
      const dlDuration = cfg.downloadDurationSec * 1000;
      const dlStart = performance.now();
      let dlBytes = 0;
      let dlActive = true;
      const loadedSamples: number[] = [];
      const downloadOne = async () => {
        while (performance.now() - dlStart < dlDuration && !signal.aborted) {
          try {
            const dlUrl = `${server.downloadUrl}${server.downloadUrl.includes('?') ? '&' : '?'}r=${Math.random()}`;
            const res = await fetch(dlUrl, { signal, cache: 'no-store' });
            if (!res.body) { const buf = await res.arrayBuffer(); dlBytes += buf.byteLength; continue; }
            const reader = res.body.getReader();
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              dlBytes += value.byteLength;
              if (performance.now() - dlStart >= dlDuration) { try { reader.cancel(); } catch { /* ignore */ } break; }
            }
          } catch (e: any) {
            if (e?.name === 'AbortError') throw e;
            break;
          }
        }
      };
      const dlProgress = async () => {
        while (performance.now() - dlStart < dlDuration && !signal.aborted) {
          await sleep(200);
          const elapsed = (performance.now() - dlStart) / 1000;
          const mbps = (dlBytes * 8) / 1_000_000 / Math.max(elapsed, 0.1);
          emit({
            ...base, phase: 'download', progress: Math.min(elapsed / (dlDuration / 1000), 1) * 0.65,
            pingMs: finalPing, jitterMs: finalJitter, packetLoss: finalLoss,
            downloadMbps: mbps, currentSpeedMbps: mbps, serverName: serverLabel,
            loadedPingMs: average(loadedSamples),
          });
        }
      };
      const loadedProbe = (async () => {
        await sleep(500);
        while (dlActive && !signal.aborted) {
          try {
            const p = await pingOnce(server.host, signal, 2500);
            if (p != null) loadedSamples.push(p);
          } catch (e: any) {
            if (e?.name === 'AbortError') break;
          }
          await sleep(800);
        }
      })();
      try {
        await Promise.all([...Array.from({ length: cfg.downloadThreads }, () => downloadOne()), dlProgress()]);
      } finally {
        dlActive = false;
      }
      await loadedProbe.catch(() => {});
      if (signal.aborted) throw new DOMException('aborted', 'AbortError');
      const dlElapsed = (performance.now() - dlStart) / 1000;
      const finalDl = (dlBytes * 8) / 1_000_000 / Math.max(dlElapsed, 0.1);
      const loadedPing = average(loadedSamples);
      emit({
        ...base, phase: 'download', progress: 0.8, pingMs: finalPing, jitterMs: finalJitter, packetLoss: finalLoss,
        downloadMbps: finalDl, currentSpeedMbps: finalDl, serverName: serverLabel, loadedPingMs: loadedPing,
      });

      // --- Upload (multi-stream) ---
      const ulDuration = cfg.uploadDurationSec * 1000;
      const ulStart = performance.now();
      let ulBytes = 0;
      const payload = new Uint8Array(256 * 1024);
      for (let i = 0; i < payload.length; i += 4096) payload[i] = i % 256;
      const uploadOne = async () => {
        while (performance.now() - ulStart < ulDuration && !signal.aborted) {
          try {
            await fetch(server.uploadUrl, { method: 'POST', body: payload, signal, cache: 'no-store', mode: 'cors', headers: { 'content-type': 'application/octet-stream' } });
            ulBytes += payload.byteLength;
          } catch (e: any) {
            if (e?.name === 'AbortError') throw e;
            try {
              await fetch(server.uploadUrl, { method: 'POST', body: payload.slice(0, 64 * 1024), signal, cache: 'no-store', mode: 'no-cors' });
              ulBytes += 64 * 1024;
            } catch (e2: any) { if (e2?.name === 'AbortError') throw e2; break; }
          }
        }
      };
      const ulProgress = async () => {
        while (performance.now() - ulStart < ulDuration && !signal.aborted) {
          await sleep(200);
          const elapsed = (performance.now() - ulStart) / 1000;
          const mbps = (ulBytes * 8) / 1_000_000 / Math.max(elapsed, 0.1);
          emit({
            ...base, phase: 'upload', progress: 0.8 + Math.min(elapsed / (ulDuration / 1000), 1) * 0.2,
            pingMs: finalPing, jitterMs: finalJitter, packetLoss: finalLoss,
            downloadMbps: finalDl, uploadMbps: mbps, currentSpeedMbps: mbps, serverName: serverLabel, loadedPingMs: loadedPing,
          });
        }
      };
      await Promise.all([...Array.from({ length: cfg.uploadThreads }, () => uploadOne()), ulProgress()]);
      const ulElapsed = (performance.now() - ulStart) / 1000;
      const finalUl = (ulBytes * 8) / 1_000_000 / Math.max(ulElapsed, 0.1);
      emit({
        phase: 'complete', progress: 1, pingMs: finalPing, jitterMs: finalJitter, packetLoss: finalLoss,
        downloadMbps: finalDl, uploadMbps: finalUl, currentSpeedMbps: finalUl, serverName: serverLabel, loadedPingMs: loadedPing,
      });
    } catch (e: any) {
      if (e?.name === 'AbortError') { emit({ ...base, phase: 'idle', progress: 0, currentSpeedMbps: 0 }); return; }
      emit({ ...base, phase: 'error', error: e?.message || 'Speed test gagal. Periksa koneksi internet.' });
    }
  }
}
