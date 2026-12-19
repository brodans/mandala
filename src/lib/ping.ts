export interface PingResult {
  url: string;
  ok: boolean;
  ms: number;
  status?: number;
  error?: string;
  at: number;
}

export async function pingUrl(url: string, timeoutMs = 8000): Promise<PingResult> {
  const started = performance.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { method: 'GET', cache: 'no-store', mode: 'no-cors', signal: ctrl.signal });
    const ms = performance.now() - started;
    clearTimeout(timer);
    return { url, ok: true, ms, status: res.status || 0, at: Date.now() };
  } catch (e: any) {
    clearTimeout(timer);
    const ms = performance.now() - started;
    return { url, ok: false, ms, error: e?.name === 'AbortError' ? 'Timeout' : (e?.message || 'Error'), at: Date.now() };
  }
}

export async function pingMultiple(urls: string[]): Promise<PingResult[]> {
  const out: PingResult[] = [];
  for (const url of urls) {
    // sequential to avoid skew
    out.push(await pingUrl(url));
  }
  return out;
}

export const DEFAULT_PING_TARGETS = [
  'https://www.google.com/generate_204',
  'https://cloudflare.com/cdn-cgi/trace',
  'https://1.1.1.1/cdn-cgi/trace',
  'https://www.gstatic.com/generate_204',
];
