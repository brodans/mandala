/**
 * HAR 1.2 export/import for ProxyPin capture history.
 * Pure conversion between `ProxyHistoryItem[]` and the HTTP Archive format
 * so captures can be inspected in browser DevTools or other proxy tools.
 */
import type { ProxyHistoryItem } from './proxyTools';

type HarHeader = { name: string; value: string };

function parseHeaderJson(raw: string): Record<string, string> {
  try {
    const parsed = JSON.parse(raw || '{}');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) out[k] = String(v ?? '');
    return out;
  } catch {
    return {};
  }
}

function parseHeaderText(raw: string): HarHeader[] {
  const out: HarHeader[] = [];
  const text = (raw || '').trim();
  if (!text) return out;
  if (text.startsWith('{')) {
    for (const [name, value] of Object.entries(parseHeaderJson(text))) out.push({ name, value });
    return out;
  }
  for (const line of text.split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx <= 0) continue;
    out.push({ name: line.slice(0, idx).trim(), value: line.slice(idx + 1).trim() });
  }
  return out;
}

function headerValue(list: HarHeader[], name: string): string {
  const hit = list.find((h) => h.name.toLowerCase() === name.toLowerCase());
  return hit?.value || '';
}

function parseQuery(url: string): { name: string; value: string }[] {
  try {
    const u = new URL(url);
    const out: { name: string; value: string }[] = [];
    u.searchParams.forEach((value, name) => out.push({ name, value }));
    return out;
  } catch {
    return [];
  }
}

function parseStatus(status: string): { code: number; text: string } {
  const m = /^(\d{3})\s*(.*)$/.exec((status || '').trim());
  if (m) return { code: Number(m[1]), text: m[2] || '' };
  return { code: 0, text: status || '' };
}

function mimeType(headers: HarHeader[]): string {
  return headerValue(headers, 'content-type') || 'application/octet-stream';
}

/** Convert capture history items into a HAR 1.2 document. */
export function exportHar(items: ProxyHistoryItem[], creator = 'Mandala ProxyPin'): Record<string, unknown> {
  const entries = (items || []).map((h) => {
    const reqHeaders = parseHeaderJson(h.reqHeaders);
    const reqHeaderList: HarHeader[] = Object.entries(reqHeaders).map(([name, value]) => ({ name, value }));
    const respHeaderList = parseHeaderText(h.headers);
    const st = parseStatus(h.status);
    const started = new Date(Number(h.ts) || Date.now());
    const iso = Number.isNaN(started.getTime()) ? new Date().toISOString() : started.toISOString();
    const time = Math.max(0, Number(h.ms) || 0);
    const reqBody = h.reqBody || '';
    const respBody = h.body || '';
    const method = (h.method || 'GET').toUpperCase();

    const request: Record<string, unknown> = {
      method,
      url: h.url || '',
      httpVersion: 'HTTP/1.1',
      cookies: [],
      headers: reqHeaderList,
      queryString: parseQuery(h.url || ''),
      headersSize: -1,
      bodySize: reqBody ? new Blob([reqBody]).size : 0,
    };
    if (reqBody && !['GET', 'HEAD'].includes(method)) {
      request.postData = { mimeType: headerValue(reqHeaderList, 'content-type') || 'application/octet-stream', text: reqBody };
    }

    const response: Record<string, unknown> = {
      status: st.code,
      statusText: st.text,
      httpVersion: 'HTTP/1.1',
      cookies: [],
      headers: respHeaderList,
      content: {
        size: new Blob([respBody]).size,
        mimeType: mimeType(respHeaderList),
        text: respBody,
      },
      redirectURL: headerValue(respHeaderList, 'location'),
      headersSize: -1,
      bodySize: new Blob([respBody]).size,
    };

    return {
      startedDateTime: iso,
      time,
      request,
      response,
      cache: {},
      timings: { blocked: -1, dns: -1, connect: -1, send: 0, wait: time, receive: 0, ssl: -1 },
    };
  });

  return {
    log: {
      version: '1.2',
      creator: { name: creator, version: '1.0' },
      pages: [],
      entries,
    },
  };
}

function decodeBase64Text(value: string): string {
  try {
    const bin = atob(value.replace(/\s+/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  } catch {
    return '';
  }
}

let harSeq = 0;
function harId(): string {
  harSeq += 1;
  return `har_${Date.now().toString(36)}_${harSeq.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

/** Parse a HAR 1.2 document (object or JSON string) into capture history items. */
export function importHar(input: string | Record<string, unknown>): ProxyHistoryItem[] {
  let doc: any = input;
  if (typeof input === 'string') {
    try {
      doc = JSON.parse(input);
    } catch (e: any) {
      throw new Error('File HAR bukan JSON yang valid: ' + (e?.message || e));
    }
  }
  const entries = doc?.log?.entries;
  if (!Array.isArray(entries)) throw new Error('Struktur HAR tidak valid (log.entries tidak ditemukan).');

  const out: ProxyHistoryItem[] = [];
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object') continue;
    const req = entry.request || {};
    const res = entry.response || {};
    const url = String(req.url || '');
    if (!url) continue;
    const started = Date.parse(String(entry.startedDateTime || ''));
    const ts = Number.isFinite(started) ? started : Date.now();
    const reqHeaderList: HarHeader[] = Array.isArray(req.headers) ? req.headers.filter((h: any) => h && typeof h === 'object').map((h: any) => ({ name: String(h.name ?? ''), value: String(h.value ?? '') })) : [];
    const respHeaderList: HarHeader[] = Array.isArray(res.headers) ? res.headers.filter((h: any) => h && typeof h === 'object').map((h: any) => ({ name: String(h.name ?? ''), value: String(h.value ?? '') })) : [];
    const reqHeadersObj: Record<string, string> = {};
    for (const h of reqHeaderList) if (h.name) reqHeadersObj[h.name] = h.value;
    const post = req.postData;
    let reqBody = '';
    if (post && typeof post === 'object') {
      if (typeof post.text === 'string') reqBody = post.text;
      else if (Array.isArray(post.params)) reqBody = post.params.map((p: any) => `${p?.name ?? ''}=${p?.value ?? ''}`).join('&');
    }
    const content = res.content || {};
    let body = typeof content.text === 'string' ? content.text : '';
    if (content.encoding === 'base64' && body) body = decodeBase64Text(body);
    const status = Number(res.status) || 0;
    const statusText = String(res.statusText || '').trim();
    const statusLabel = status > 0 ? `${status}${statusText ? ` ${statusText}` : ''}` : (statusText || 'ERROR');
    const method = String(req.method || 'GET').toUpperCase();
    const time = Math.max(0, Math.round(Number(entry.time) || 0));

    out.push({
      id: harId(),
      ts,
      method,
      url,
      status: statusLabel,
      ms: time,
      headers: respHeaderList.map((h) => `${h.name}: ${h.value}`).join('\n'),
      body,
      reqHeaders: Object.keys(reqHeadersObj).length ? JSON.stringify(reqHeadersObj, null, 2) : '{}',
      reqBody,
    });
  }
  return out;
}
