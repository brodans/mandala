import { store } from './storage';

export interface DiagnosticResult {
  name: string;
  ok: boolean;
  detail: string;
}

export async function runDiagnostics(): Promise<DiagnosticResult[]> {
  const results: DiagnosticResult[] = [];

  // Browser/network
  results.push({
    name: 'Koneksi Internet',
    ok: navigator.onLine,
    detail: navigator.onLine ? 'Online' : 'Offline',
  });

  const nav: any = navigator as any;
  const conn = nav.connection || nav.mozConnection || nav.webkitConnection;
  results.push({
    name: 'Network Information API',
    ok: !!conn,
    detail: conn ? `${conn.effectiveType || '-'} / downlink ${conn.downlink ?? '-'} Mbps / rtt ${conn.rtt ?? '-'} ms` : 'Tidak tersedia di runtime ini',
  });

  // Storage
  try {
    const k = '__mandala_test__';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    results.push({ name: 'Local Storage', ok: true, detail: 'Bisa baca/tulis' });
  } catch (e: any) {
    results.push({ name: 'Local Storage', ok: false, detail: e?.message || 'Gagal' });
  }

  // Secure context
  results.push({
    name: 'Secure Context',
    ok: window.isSecureContext,
    detail: window.isSecureContext ? 'Secure (HTTPS/localhost)' : 'Tidak secure',
  });

  // Performance API
  results.push({
    name: 'Performance API',
    ok: typeof performance !== 'undefined' && !!performance.now,
    detail: typeof performance !== 'undefined' ? 'Tersedia' : 'Tidak tersedia',
  });

  // Fetch
  results.push({
    name: 'Fetch API',
    ok: typeof fetch === 'function',
    detail: typeof fetch === 'function' ? 'Tersedia' : 'Tidak tersedia',
  });

  // Tauri runtime
  const tauri = !!((window as any).__TAURI_INTERNALS__ || (window as any).__TAURI__);
  results.push({
    name: 'Tauri Runtime',
    ok: tauri,
    detail: tauri ? 'Terdeteksi' : 'Tidak terdeteksi (mode web/dev biasa)',
  });

  // Android bridge
  const android = !!(window as any).AndroidMandala;
  results.push({
    name: 'Android Bridge',
    ok: android,
    detail: android ? 'AndroidMandala tersedia' : 'Tidak tersedia (bukan build Android / bridge belum injeksi)',
  });

  // Simple local latency test
  const t0 = performance.now();
  await new Promise((r) => setTimeout(r, 0));
  const t1 = performance.now();
  results.push({
    name: 'Event Loop Latency',
    ok: (t1 - t0) < 50,
    detail: `${(t1 - t0).toFixed(2)} ms`,
  });

  return results;
}

export function exportSettings() {
  const keys = Object.keys(localStorage).filter((k) => k.startsWith('mandala_'));
  const data: Record<string, string> = {};
  for (const k of keys) data[k] = localStorage.getItem(k) || '';
  return JSON.stringify({ app: 'MandalaNet', version: 1, exportedAt: new Date().toISOString(), data }, null, 2);
}

export function importSettings(json: string): number {
  const parsed = JSON.parse(json);
  const data = parsed?.data;
  if (!data || typeof data !== 'object') throw new Error('Format tidak valid');
  let count = 0;
  for (const [k, v] of Object.entries(data)) {
    if (k.startsWith('mandala_') && typeof v === 'string') {
      localStorage.setItem(k, v);
      count++;
    }
  }
  return count;
}

export function clearAllSettings() {
  const keys = Object.keys(localStorage).filter((k) => k.startsWith('mandala_'));
  for (const k of keys) localStorage.removeItem(k);
}
