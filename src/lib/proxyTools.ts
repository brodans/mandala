/**
 * ProxyPin toolbox utilities (pure functions, browser + Tauri friendly).
 * Kept dependency-free so they can be unit tested and reused by other pages.
 */

export type HashAlgo = 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512';

export interface ProxyRequestDraft {
  method: string;
  url: string;
  headers: string; // JSON object string
  body: string;
}

export interface ProxyHistoryItem {
  id: string;
  ts: number;
  method: string;
  url: string;
  status: string;
  ms: number;
  headers: string;
  body: string;
  reqHeaders: string;
  reqBody: string;
}

export interface DiffRow {
  t: 'same' | 'add' | 'del';
  l: string;
}

export function copyText(text: string): void {
  try {
    navigator.clipboard?.writeText(text).catch(() => {});
  } catch {
    // clipboard may be unavailable in some WebViews
  }
}

export function b64Encode(s: string): string {
  try {
    return btoa(unescape(encodeURIComponent(s)));
  } catch {
    return 'Error: input tidak valid untuk Base64';
  }
}

export function b64Decode(s: string): string {
  try {
    const norm = s.replace(/-/g, '+').replace(/_/g, '/');
    return decodeURIComponent(escape(atob(norm)));
  } catch {
    return 'Error: Base64 tidak valid';
  }
}

export function toHex(s: string): string {
  return Array.from(new TextEncoder().encode(s))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join(' ');
}

export function fromHex(s: string): string {
  try {
    const clean = s.replace(/[^0-9a-fA-F]/g, '');
    if (clean.length % 2 !== 0) return 'Error: hex tidak valid';
    const bytes = new Uint8Array((clean.match(/.{1,2}/g) || []).map((x) => parseInt(x, 16)));
    return new TextDecoder().decode(bytes);
  } catch {
    return 'Error: hex tidak valid';
  }
}

export function urlEncode(s: string): string {
  return encodeURIComponent(s);
}

export function urlDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return 'Error: URL decode gagal';
  }
}

export async function digestHex(algo: HashAlgo, text: string): Promise<string> {
  const buf = await crypto.subtle.digest(algo, new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function uuidv4(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function simpleDiff(a: string, b: string): DiffRow[] {
  const al = a.split('\n');
  const bl = b.split('\n');
  const max = Math.max(al.length, bl.length);
  const out: DiffRow[] = [];
  for (let i = 0; i < max; i++) {
    const x = al[i];
    const y = bl[i];
    if (x === y) out.push({ t: 'same', l: x ?? '' });
    else if (x === undefined) out.push({ t: 'add', l: y ?? '' });
    else if (y === undefined) out.push({ t: 'del', l: x ?? '' });
    else {
      out.push({ t: 'del', l: x });
      out.push({ t: 'add', l: y });
    }
  }
  return out;
}

/** Format a Unix seconds or milliseconds input into a readable multi-line result. */
export function convertTimestamp(rawInput: string): string {
  const raw = rawInput.trim();
  if (!raw) return '';
  const n = Number(raw);
  if (!Number.isFinite(n)) return 'Input tidak valid';
  const ms = raw.length <= 10 ? n * 1000 : n;
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return 'Input tidak valid';
  return [
    `ISO: ${d.toISOString()}`,
    `Local: ${d.toLocaleString()}`,
    `Unix (s): ${Math.floor(d.getTime() / 1000)}`,
    `Unix (ms): ${d.getTime()}`,
  ].join('\n');
}

export function formatJson(input: string, minify = false): string {
  try {
    const obj = JSON.parse(input);
    return JSON.stringify(obj, null, minify ? undefined : 2);
  } catch (e: any) {
    return 'JSON tidak valid: ' + (e?.message || e);
  }
}

export function testRegex(pattern: string, flags: string, text: string): string {
  try {
    const re = new RegExp(pattern, flags);
    const matches: string[] = [];
    if (re.global) {
      let m: RegExpExecArray | null;
      while ((m = re.exec(text)) !== null) {
        matches.push(JSON.stringify(m));
        if (m[0] === '') re.lastIndex++;
      }
    } else {
      const m = text.match(re);
      if (m) matches.push(JSON.stringify(m));
    }
    return matches.length ? matches.join('\n') : '(tidak ada match)';
  } catch (e: any) {
    return 'Regex error: ' + (e?.message || e);
  }
}

export function parseUrlDetails(input: string): string {
  try {
    const u = new URL(input);
    const params: string[] = [];
    u.searchParams.forEach((v, k) => params.push(`${k} = ${v}`));
    return [
      `origin: ${u.origin}`,
      `protocol: ${u.protocol}`,
      `host: ${u.host}`,
      `pathname: ${u.pathname}`,
      `hash: ${u.hash}`,
      `search: ${u.search}`,
      '',
      'Query Params:',
      ...(params.length ? params : ['(none)']),
    ].join('\n');
  } catch (e: any) {
    return 'URL tidak valid: ' + (e?.message || e);
  }
}

export function decodeJwt(token: string): string {
  try {
    const parts = token.trim().split('.');
    if (parts.length < 2) throw new Error('Format JWT tidak valid');
    const decode = (p: string) => {
      const decoded = b64Decode(p.replace(/-/g, '+').replace(/_/g, '/'));
      if (decoded.startsWith('Error:')) throw new Error(decoded);
      return JSON.parse(decoded || '{}');
    };
    const header = decode(parts[0]);
    const payload = decode(parts[1]);
    return JSON.stringify({ header, payload, signature: parts[2] || '' }, null, 2);
  } catch (e: any) {
    return 'JWT decode error: ' + (e?.message || e);
  }
}

export function parseHeadersJson(headers: string): Record<string, string> {
  const trimmed = (headers || '').trim();
  if (!trimmed) return {};
  const parsed = JSON.parse(trimmed);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Headers harus JSON object yang valid');
  }
  return parsed as Record<string, string>;
}

export function shellQuote(value: string): string {
  return `'${String(value).replace(/'/g, "'\\''")}'`;
}

/** Build a complete cURL command including headers and body when present. */
export function buildCurl(req: ProxyRequestDraft): string {
  const parts: string[] = [`curl -X ${req.method}`];
  try {
    const headers = parseHeadersJson(req.headers);
    for (const [k, v] of Object.entries(headers)) {
      parts.push(`-H ${shellQuote(`${k}: ${v}`)}`);
    }
  } catch {
    // ignore invalid headers for cURL copy
  }
  if (req.body && !['GET', 'HEAD'].includes(req.method)) {
    parts.push(`--data-raw ${shellQuote(req.body)}`);
  }
  parts.push(shellQuote(req.url));
  return parts.join(' \\\n  ');
}

/** Build a fetch() snippet including headers and body when present. */
export function buildFetch(req: ProxyRequestDraft): string {
  const lines: string[] = [];
  lines.push(`const res = await fetch(${JSON.stringify(req.url)}, {`);
  lines.push(`  method: ${JSON.stringify(req.method)},`);
  try {
    const headers = parseHeadersJson(req.headers);
    if (Object.keys(headers).length) {
      lines.push(`  headers: ${JSON.stringify(headers, null, 2).replace(/\n/g, '\n  ')},`);
    }
  } catch {
    // skip headers if invalid
  }
  if (req.body && !['GET', 'HEAD'].includes(req.method)) {
    lines.push(`  body: ${JSON.stringify(req.body)},`);
  }
  lines.push('});');
  lines.push('const text = await res.text();');
  return lines.join('\n');
}

/** Parse a pasted cURL command into a request draft. */
export function parseCurl(command: string): Partial<ProxyRequestDraft> {
  const t = command.trim();
  const url = t.match(/https?:\/\/[^\s'"]+/)?.[0] || '';
  const methodMatch = t.match(/-X\s+([A-Z]+)/i)?.[1];
  const method = (methodMatch || (t.includes('--data') || /(^|\s)-d\s/.test(t) ? 'POST' : 'GET')).toUpperCase();
  const headers: Record<string, string> = {};
  const hr = /(?:-H|--header)\s+['"]([^'"]+)['"]/g;
  let mm: RegExpExecArray | null;
  while ((mm = hr.exec(t)) !== null) {
    const idx = mm[1].indexOf(':');
    if (idx > 0) headers[mm[1].slice(0, idx).trim()] = mm[1].slice(idx + 1).trim();
  }
  const bodyMatch = t.match(/(?:--data(?:-raw)?|-d)\s+(['"])([\s\S]*?)\1/);
  const body = bodyMatch?.[2] || '';
  const out: Partial<ProxyRequestDraft> = { method, url, body };
  if (Object.keys(headers).length) out.headers = JSON.stringify(headers, null, 2);
  return out;
}

/** Compose proxy env exports for shell usage. */
export function proxyEnvExports(host: string, port: number, type: string): string {
  const scheme = type.toUpperCase() === 'SOCKS5' ? 'socks5' : type.toUpperCase() === 'HTTPS' ? 'https' : 'http';
  const url = `${scheme}://${host}:${port}`;
  return [
    `export HTTP_PROXY=${url}`,
    `export HTTPS_PROXY=${url}`,
    `export ALL_PROXY=${url}`,
  ].join('\n');
}

export type EnvVars = Record<string, string>;

export interface EnvRow {
  id: string;
  key: string;
  value: string;
}

/** Replace `{{name}}` placeholders in a string using the provided variables. */
export function applyEnv(text: string, env: EnvVars): string {
  if (!text) return '';
  return text.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (match, key) => {
    return Object.prototype.hasOwnProperty.call(env, key) ? env[key] : match;
  });
}

/** Substitute environment variables across URL, headers and body of a request draft. */
export function applyEnvToRequest(req: ProxyRequestDraft, env: EnvVars): ProxyRequestDraft {
  return {
    method: req.method,
    url: applyEnv(req.url, env),
    headers: applyEnv(req.headers, env),
    body: applyEnv(req.body, env),
  };
}

/** Names of placeholders referenced in a draft that are not defined in env. */
export function missingEnvVars(req: ProxyRequestDraft, env: EnvVars): string[] {
  const missing = new Set<string>();
  const scan = (text: string) => {
    const re = /\{\{\s*([\w.-]+)\s*\}\}/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text || '')) !== null) {
      if (!Object.prototype.hasOwnProperty.call(env, m[1])) missing.add(m[1]);
    }
  };
  scan(req.url);
  scan(req.headers);
  scan(req.body);
  return Array.from(missing);
}

export function envRowsToRecord(rows: EnvRow[]): EnvVars {
  const out: EnvVars = {};
  for (const r of rows || []) {
    const key = (r.key || '').trim();
    if (key) out[key] = r.value ?? '';
  }
  return out;
}

/** Trigger a client-side file download for text content. */
export function downloadTextFile(filename: string, content: string, mime = 'application/json'): void {
  try {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 500);
  } catch {
    // download may be blocked in some embedded WebViews
  }
}
