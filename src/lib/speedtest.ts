import type { SpeedTestServer, SpeedTestState } from '../types';

export const defaultServers: SpeedTestServer[] = [
  { id: 'auto', name: 'Auto Select', location: 'Best Server', host: 'speed.cloudflare.com', downloadUrl: 'https://speed.cloudflare.com/__down?bytes=50000000', uploadUrl: 'https://speed.cloudflare.com/__up' },
  { id: 'cgk', name: 'Cloudflare', location: 'Jakarta', host: 'speed.cloudflare.com', downloadUrl: 'https://speed.cloudflare.com/__down?bytes=50000000', uploadUrl: 'https://speed.cloudflare.com/__up' },
  { id: 'sub', name: 'Cloudflare', location: 'Surabaya', host: 'speed.cloudflare.com', downloadUrl: 'https://speed.cloudflare.com/__down?bytes=50000000', uploadUrl: 'https://speed.cloudflare.com/__up' },
  { id: 'sin', name: 'Cloudflare', location: 'Singapore', host: 'speed.cloudflare.com', downloadUrl: 'https://speed.cloudflare.com/__down?bytes=50000000', uploadUrl: 'https://speed.cloudflare.com/__up' },
];

type Listener = (s: SpeedTestState) => void;

function jitter(values: number[]): number {
  if (values.length < 2) return 0;
  let sum = 0;
  for (let i = 1; i < values.length; i++) sum += Math.abs(values[i] - values[i - 1]);
  return Math.round(sum / (values.length - 1));
}

export class SpeedTestEngine {
  private abort: AbortController | null = null;

  stop() { this.abort?.abort(); this.abort = null; }

  async run(requested: SpeedTestServer, onUpdate: Listener) {
    this.stop();
    this.abort = new AbortController();
    const signal = this.abort.signal;
    const emit = (s: SpeedTestState) => onUpdate(s);

    const base: SpeedTestState = { phase: 'ping', progress: 0, pingMs: 0, jitterMs: 0, packetLoss: 0, downloadMbps: 0, uploadMbps: 0, currentSpeedMbps: 0, serverName: requested.name };
    try {
      emit({ ...base });
      // Ping
      const pings: number[] = [];
      let failed = 0;
      const iterations = 10;
      for (let i = 1; i <= iterations; i++) {
        if (signal.aborted) throw new DOMException('aborted', 'AbortError');
        const t0 = performance.now();
        try {
          await fetch(`https://${requested.host}/cdn-cgi/trace?_=${Date.now()}-${i}`, { signal, cache: 'no-store', mode: 'cors' });
          pings.push(performance.now() - t0);
        } catch (e: any) {
          if (e?.name === 'AbortError') throw e;
          failed++;
        }
        const avg = pings.length ? pings.reduce((a,b)=>a+b,0)/pings.length : 0;
        emit({ ...base, phase: 'ping', progress: i/iterations, pingMs: avg, jitterMs: jitter(pings), packetLoss: (failed/i)*100, serverName: requested.name });
        await new Promise(r => setTimeout(r, 80));
      }
      const finalPing = pings.length ? pings.reduce((a,b)=>a+b,0)/pings.length : 0;
      const finalJitter = jitter(pings);
      const finalLoss = (failed/iterations)*100;

      // Download
      const dlDuration = 10000;
      const dlStart = performance.now();
      let dlBytes = 0;
      const dlThreads = 4;
      const downloadOne = async () => {
        while (performance.now() - dlStart < dlDuration && !signal.aborted) {
          try {
            const res = await fetch(`${requested.downloadUrl}&r=${Math.random()}`, { signal, cache: 'no-store' });
            if (!res.body) { const buf = await res.arrayBuffer(); dlBytes += buf.byteLength; continue; }
            const reader = res.body.getReader();
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              dlBytes += value.byteLength;
              if (performance.now() - dlStart >= dlDuration) { try { reader.cancel(); } catch {} break; }
            }
          } catch (e: any) {
            if (e?.name === 'AbortError') throw e;
            break;
          }
        }
      };
      const dlProgress = async () => {
        while (performance.now() - dlStart < dlDuration && !signal.aborted) {
          await new Promise(r => setTimeout(r, 200));
          const elapsed = (performance.now() - dlStart) / 1000;
          const mbps = (dlBytes * 8) / 1_000_000 / Math.max(elapsed, 0.1);
          emit({ ...base, phase: 'download', progress: Math.min(elapsed / (dlDuration/1000), 1), pingMs: finalPing, jitterMs: finalJitter, packetLoss: finalLoss, downloadMbps: mbps, currentSpeedMbps: mbps, serverName: requested.name });
        }
      };
      await Promise.all([...Array.from({length: dlThreads}, () => downloadOne()), dlProgress()]);
      const dlElapsed = (performance.now() - dlStart) / 1000;
      const finalDl = (dlBytes * 8) / 1_000_000 / Math.max(dlElapsed, 0.1);
      emit({ ...base, phase: 'download', progress: 1, pingMs: finalPing, jitterMs: finalJitter, packetLoss: finalLoss, downloadMbps: finalDl, currentSpeedMbps: finalDl, serverName: requested.name });

      // Upload
      const ulDuration = 8000;
      const ulStart = performance.now();
      let ulBytes = 0;
      const payload = new Uint8Array(256 * 1024);
      for (let i=0;i<payload.length;i+=4096) payload[i]=i%256;
      const uploadOne = async () => {
        while (performance.now() - ulStart < ulDuration && !signal.aborted) {
          try {
            await fetch(requested.uploadUrl, { method: 'POST', body: payload, signal, cache: 'no-store', mode: 'cors', headers: { 'content-type': 'application/octet-stream' } });
            ulBytes += payload.byteLength;
          } catch (e: any) {
            if (e?.name === 'AbortError') throw e;
            // try smaller fallback
            try { await fetch(requested.uploadUrl, { method: 'POST', body: payload.slice(0, 64*1024), signal, cache: 'no-store', mode: 'no-cors' }); ulBytes += 64*1024; } catch (e2:any) { if (e2?.name==='AbortError') throw e2; break; }
          }
        }
      };
      const ulProgress = async () => {
        while (performance.now() - ulStart < ulDuration && !signal.aborted) {
          await new Promise(r => setTimeout(r, 200));
          const elapsed = (performance.now() - ulStart) / 1000;
          const mbps = (ulBytes * 8) / 1_000_000 / Math.max(elapsed, 0.1);
          emit({ ...base, phase: 'upload', progress: Math.min(elapsed / (ulDuration/1000), 1), pingMs: finalPing, jitterMs: finalJitter, packetLoss: finalLoss, downloadMbps: finalDl, uploadMbps: mbps, currentSpeedMbps: mbps, serverName: requested.name });
        }
      };
      const ulThreads = 2;
      await Promise.all([...Array.from({length: ulThreads}, () => uploadOne()), ulProgress()]);
      const ulElapsed = (performance.now() - ulStart) / 1000;
      const finalUl = (ulBytes * 8) / 1_000_000 / Math.max(ulElapsed, 0.1);
      emit({ phase: 'complete', progress: 1, pingMs: finalPing, jitterMs: finalJitter, packetLoss: finalLoss, downloadMbps: finalDl, uploadMbps: finalUl, currentSpeedMbps: finalUl, serverName: requested.name });
    } catch (e: any) {
      if (e?.name === 'AbortError') { emit({ ...base, phase: 'idle', progress: 0, currentSpeedMbps: 0 }); return; }
      emit({ ...base, phase: 'error', error: e?.message || 'Speed test gagal. Periksa koneksi internet.' });
    }
  }
}
