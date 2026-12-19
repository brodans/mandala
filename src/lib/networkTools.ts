export interface HttpCheckResult {
  url: string;
  ok: boolean;
  status: number;
  ms: number;
  bytes?: number;
  contentType?: string;
  error?: string;
}

export async function httpCheck(url: string, timeoutMs = 10000): Promise<HttpCheckResult> {
  const started = performance.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { cache: 'no-store', signal: ctrl.signal });
    const text = await res.text();
    clearTimeout(timer);
    return {
      url,
      ok: res.ok,
      status: res.status,
      ms: performance.now() - started,
      bytes: text.length,
      contentType: res.headers.get('content-type') || undefined,
    };
  } catch (e: any) {
    clearTimeout(timer);
    return {
      url,
      ok: false,
      status: 0,
      ms: performance.now() - started,
      error: e?.name === 'AbortError' ? 'Timeout' : (e?.message || 'Error'),
    };
  }
}

export interface DnsResult {
  name: string;
  type: string;
  ttl?: number;
  data: string;
}

export async function dohLookup(name: string, type = 'A'): Promise<DnsResult[]> {
  const url = `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${encodeURIComponent(type)}`;
  const res = await fetch(url, { headers: { accept: 'application/dns-json' } });
  if (!res.ok) throw new Error(`DNS query gagal (${res.status})`);
  const json = await res.json();
  const answers = Array.isArray(json.Answer) ? json.Answer : [];
  return answers.map((a: any) => ({
    name: String(a.name || name),
    type: String(a.type || type),
    ttl: Number(a.TTL || 0),
    data: String(a.data || ''),
  }));
}

export interface PublicIpInfo {
  ip?: string;
  city?: string;
  region?: string;
  country?: string;
  org?: string;
  timezone?: string;
  raw?: any;
  error?: string;
}

export async function fetchPublicIpInfo(): Promise<PublicIpInfo> {
  try {
    const res = await fetch('https://ipapi.co/json/', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const j = await res.json();
    return {
      ip: j.ip,
      city: j.city,
      region: j.region,
      country: j.country_name || j.country,
      org: j.org,
      timezone: j.timezone,
      raw: j,
    };
  } catch (e: any) {
    return { error: e?.message || 'Gagal mengambil info IP publik' };
  }
}
