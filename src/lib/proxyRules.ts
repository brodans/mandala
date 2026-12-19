/**
 * ProxyPin rules / rewrite / script engine (pure, DOM-free).
 *
 * Rules are evaluated locally against a request draft exactly like a proxy
 * intercept pipeline would: match URL/method, then apply block, redirect,
 * header/body rewrite, mock response, delay, highlight or custom script.
 * The engine is also used by the rule tester UI so it stays deterministic.
 */
import {
  applyEnv,
  parseHeadersJson,
  type EnvRow,
  type EnvVars,
  type ProxyHistoryItem,
  type ProxyRequestDraft,
} from './proxyTools';

export type ProxyRuleAction =
  | 'highlight'
  | 'block'
  | 'redirect'
  | 'rewrite-header'
  | 'rewrite-body'
  | 'mock'
  | 'delay'
  | 'script';

export type ProxyRuleMatchType = 'contains' | 'wildcard' | 'regex' | 'domain' | 'exact';

export type ProxyRuleMethod = 'ANY' | 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS';

export interface ProxyRule {
  id: string;
  name: string;
  enabled: boolean;
  matchType: ProxyRuleMatchType;
  match: string;
  methods: ProxyRuleMethod[];
  action: ProxyRuleAction;
  headerName?: string;
  headerValue?: string;
  replacement?: string;
  statusCode?: number;
  responseHeaders?: string;
  responseBody?: string;
  delayMs?: number;
  scriptId?: string;
  note?: string;
  createdAt?: number;
}

export interface ProxyScript {
  id: string;
  name: string;
  description?: string;
  enabled: boolean;
  code: string;
  updatedAt?: number;
}

export interface ProxySavedRequest {
  id: string;
  name: string;
  method: string;
  url: string;
  headers: string;
  body: string;
  createdAt?: number;
}

export interface ProxyFavorite {
  id: string;
  name: string;
  method: string;
  url: string;
  headers: string;
  body: string;
  note?: string;
  ts?: number;
}

export interface ProxyMockResponse {
  statusCode: number;
  headers: string;
  body: string;
}

export interface ProxyMatchedRule {
  ruleId: string;
  name: string;
  action: ProxyRuleAction;
  detail: string;
}

export interface ProxyRuleResult {
  matched: ProxyMatchedRule[];
  blocked: boolean;
  delayMs: number;
  request: ProxyRequestDraft;
  mock?: ProxyMockResponse;
  notes: string[];
  logs: string[];
}

export interface ProxyScriptRun {
  request: ProxyRequestDraft;
  mock?: ProxyMockResponse;
  logs: string[];
  error?: string;
}

export interface ProxyBundle {
  app: 'mandala-proxypin';
  version: 1;
  exportedAt: string;
  rules?: ProxyRule[];
  scripts?: ProxyScript[];
  favorites?: ProxyFavorite[];
  env?: EnvRow[];
}

export const RULE_ACTIONS: { value: ProxyRuleAction; label: string }[] = [
  { value: 'highlight', label: 'Highlight (tandai)' },
  { value: 'block', label: 'Block (tolak)' },
  { value: 'redirect', label: 'Redirect URL' },
  { value: 'rewrite-header', label: 'Rewrite Header' },
  { value: 'rewrite-body', label: 'Rewrite Body' },
  { value: 'mock', label: 'Mock Response' },
  { value: 'delay', label: 'Delay (simulasi latensi)' },
  { value: 'script', label: 'Jalankan Script' },
];

export const RULE_MATCH_TYPES: { value: ProxyRuleMatchType; label: string }[] = [
  { value: 'domain', label: 'Domain (termasuk subdomain)' },
  { value: 'contains', label: 'URL mengandung teks' },
  { value: 'wildcard', label: 'Wildcard (* dan ?)' },
  { value: 'regex', label: 'Regex' },
  { value: 'exact', label: 'URL sama persis' },
];

export const RULE_METHODS: ProxyRuleMethod[] = ['ANY', 'GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];

function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createDefaultRule(overrides: Partial<ProxyRule> = {}): ProxyRule {
  return {
    id: newId('rule'),
    name: 'Rule baru',
    enabled: true,
    matchType: 'contains',
    match: '',
    methods: ['ANY'],
    action: 'highlight',
    createdAt: Date.now(),
    ...overrides,
  };
}

export const SCRIPT_TEMPLATE = `// req = { method, url, headers (JSON string), body }
// return req (diubah) atau { response: { statusCode, headers, body } }
const headers = JSON.parse(req.headers || '{}');
headers['X-Proxy-Script'] = 'mandala';
console.log('Script dijalankan untuk', req.method, req.url);
return { ...req, headers: JSON.stringify(headers, null, 2) };`;

export function createDefaultScript(overrides: Partial<ProxyScript> = {}): ProxyScript {
  return {
    id: newId('script'),
    name: 'Script baru',
    description: '',
    enabled: true,
    code: SCRIPT_TEMPLATE,
    updatedAt: Date.now(),
    ...overrides,
  };
}

export interface ProxyRulePreset {
  id: string;
  label: string;
  hint: string;
  rule: Partial<ProxyRule>;
}

export const PROXY_RULE_PRESETS: ProxyRulePreset[] = [
  {
    id: 'block-tracker',
    label: 'Blokir domain tracker',
    hint: 'Block semua request ke doubleclick.net dan subdomainnya',
    rule: { name: 'Blokir DoubleClick', matchType: 'domain', match: 'doubleclick.net', action: 'block' },
  },
  {
    id: 'mock-json',
    label: 'Mock JSON /api/mock',
    hint: 'Balas request /api/mock dengan JSON lokal',
    rule: {
      name: 'Mock /api/mock',
      matchType: 'contains',
      match: '/api/mock',
      action: 'mock',
      statusCode: 200,
      responseHeaders: '{\n  "Content-Type": "application/json"\n}',
      responseBody: '{\n  "ok": true,\n  "source": "mandala-mock"\n}',
    },
  },
  {
    id: 'https-redirect',
    label: 'Redirect http → https',
    hint: 'Ubah skema http menjadi https dengan regex capture',
    rule: {
      name: 'Upgrade ke HTTPS',
      matchType: 'regex',
      match: '^http://([^/]+)(/.*)?$',
      action: 'redirect',
      replacement: 'https://$1$2',
    },
  },
  {
    id: 'add-header',
    label: 'Tambah header X-Debug',
    hint: 'Sisipkan header X-Debug: 1 ke setiap request',
    rule: {
      name: 'Tambah X-Debug',
      matchType: 'wildcard',
      match: '*',
      action: 'rewrite-header',
      headerName: 'X-Debug',
      headerValue: '1',
    },
  },
  {
    id: 'slow-network',
    label: 'Simulasi lambat /slow',
    hint: 'Tambah delay 1500 ms untuk URL yang mengandung /slow',
    rule: { name: 'Slow network /slow', matchType: 'contains', match: '/slow', action: 'delay', delayMs: 1500 },
  },
];

function methodAllowed(rule: ProxyRule, method: string): boolean {
  const methods = (rule.methods || []).map((m) => String(m).toUpperCase());
  if (!methods.length || methods.includes('ANY')) return true;
  return methods.includes((method || 'GET').toUpperCase());
}

function wildcardToRegex(pattern: string, capture = false): RegExp {
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  const body = escaped.replace(/\*/g, capture ? '(.*)' : '.*').replace(/\?/g, capture ? '(.)' : '.');
  return new RegExp(`^${body}$`, 'i');
}

function normalizeDomainPattern(pattern: string): string {
  let p = (pattern || '').trim().toLowerCase();
  if (p.includes('://')) {
    try { p = new URL(p).hostname; } catch { /* keep raw */ }
  }
  p = p.replace(/^\*\./, '').replace(/\/.*$/, '').replace(/:\d+$/, '').replace(/\.$/, '');
  return p;
}

function hostnameOf(url: string): string {
  try { return new URL(url).hostname.toLowerCase(); } catch { return ''; }
}

/** Returns the matched text for a rule against a request, or null when not matched. */
export function matchProxyRule(rule: ProxyRule, req: ProxyRequestDraft): string | null {
  if (!rule || rule.enabled === false) return null;
  if (!methodAllowed(rule, req.method)) return null;
  const pattern = (rule.match || '').trim();
  if (!pattern) return null;
  const url = req.url || '';

  switch (rule.matchType) {
    case 'domain': {
      const domain = normalizeDomainPattern(pattern);
      const host = hostnameOf(url);
      if (!domain || !host) return null;
      if (host === domain || host.endsWith(`.${domain}`)) return host;
      return null;
    }
    case 'exact':
      return url.toLowerCase() === pattern.toLowerCase() ? url : null;
    case 'contains':
      return url.toLowerCase().includes(pattern.toLowerCase()) ? pattern : null;
    case 'wildcard': {
      try {
        const re = wildcardToRegex(pattern);
        return url.match(re)?.[0] ?? null;
      } catch {
        return null;
      }
    }
    case 'regex': {
      try {
        const re = new RegExp(pattern, 'i');
        return url.match(re)?.[0] ?? null;
      } catch {
        return null;
      }
    }
    default:
      return null;
  }
}

/** Human-readable list of problems with a rule definition (empty array = valid). */
export function validateRule(rule: ProxyRule): string[] {
  const issues: string[] = [];
  if (!(rule.name || '').trim()) issues.push('Nama rule kosong.');
  if (!(rule.match || '').trim()) issues.push('Pola match kosong.');
  if (rule.matchType === 'regex' && (rule.match || '').trim()) {
    try { new RegExp(rule.match, 'i'); } catch (e: any) { issues.push(`Regex tidak valid: ${e?.message || e}`); }
  }
  if (rule.action === 'rewrite-header' && !(rule.headerName || '').trim()) {
    issues.push('Nama header wajib diisi untuk Rewrite Header.');
  }
  if (rule.action === 'mock') {
    if (rule.responseHeaders && rule.responseHeaders.trim()) {
      try { parseHeadersJson(rule.responseHeaders); } catch (e: any) { issues.push(`Response headers: ${e?.message || e}`); }
    }
    const code = Number(rule.statusCode || 200);
    if (!Number.isInteger(code) || code < 100 || code > 599) issues.push('Status code mock harus 100–599.');
  }
  if (rule.action === 'delay' && !(Number(rule.delayMs) > 0)) issues.push('Delay harus lebih dari 0 ms.');
  if (rule.action === 'redirect' && !(rule.replacement || '').trim()) issues.push('URL tujuan redirect kosong.');
  if (rule.action === 'script' && !(rule.scriptId || '').trim()) issues.push('Pilih script untuk action Script.');
  return issues;
}

export function ruleSummary(rule: ProxyRule): string {
  const methods = !rule.methods?.length || rule.methods.includes('ANY') ? 'ANY' : rule.methods.join(',');
  const target = `${methods} • ${rule.matchType}: ${rule.match || '(kosong)'}`;
  let effect: string = rule.action;
  if (rule.action === 'redirect') effect = `redirect → ${rule.replacement || '?'}`;
  else if (rule.action === 'rewrite-header') effect = `header ${rule.headerName || '?'}: ${rule.headerValue || '(hapus)'}`;
  else if (rule.action === 'rewrite-body') effect = 'rewrite body';
  else if (rule.action === 'mock') effect = `mock ${rule.statusCode || 200}`;
  else if (rule.action === 'delay') effect = `delay ${rule.delayMs || 0} ms`;
  else if (rule.action === 'script') effect = `script ${rule.scriptId || '?'}`;
  return `${target} → ${effect}`;
}

/** Substitute env placeholders inside a rule's dynamic values. */
function ruleWithEnv(rule: ProxyRule, env: EnvVars): ProxyRule {
  return {
    ...rule,
    headerName: rule.headerName ? applyEnv(rule.headerName, env) : rule.headerName,
    headerValue: rule.headerValue ? applyEnv(rule.headerValue, env) : rule.headerValue,
    replacement: rule.replacement ? applyEnv(rule.replacement, env) : rule.replacement,
    responseHeaders: rule.responseHeaders ? applyEnv(rule.responseHeaders, env) : rule.responseHeaders,
    responseBody: rule.responseBody ? applyEnv(rule.responseBody, env) : rule.responseBody,
  };
}

function headersFromJson(headers: string): Record<string, string> {
  return parseHeadersJson(headers);
}

function stringifyHeaders(headers: Record<string, string>): string {
  return JSON.stringify(headers, null, 2);
}

/** Convert wildcard captures (`*`) in a replacement string from `$n` syntax. */
function applyWildcardRedirect(pattern: string, replacement: string, url: string): string | null {
  try {
    const re = wildcardToRegex(pattern, true);
    const m = url.match(re);
    if (!m) return null;
    return replacement.replace(/\$(\d+)/g, (_, n) => m[Number(n)] ?? '');
  } catch {
    return null;
  }
}

function normalizeMock(raw: any, env: EnvVars): ProxyMockResponse {
  const status = Number(raw?.statusCode ?? raw?.status ?? 200);
  let headers = '';
  if (typeof raw?.headers === 'string') headers = applyEnv(raw.headers, env);
  else if (raw?.headers && typeof raw.headers === 'object') headers = JSON.stringify(raw.headers, null, 2);
  const body = typeof raw?.body === 'string' ? applyEnv(raw.body, env) : raw?.body != null ? JSON.stringify(raw.body) : '';
  return {
    statusCode: Number.isInteger(status) && status >= 100 && status <= 599 ? status : 200,
    headers,
    body,
  };
}

function normalizeRequestShape(input: any, fallback: ProxyRequestDraft, env: EnvVars): ProxyRequestDraft {
  const headers = typeof input?.headers === 'string'
    ? input.headers
    : input?.headers && typeof input.headers === 'object'
      ? JSON.stringify(input.headers, null, 2)
      : fallback.headers;
  return {
    method: String(input?.method ?? fallback.method).toUpperCase(),
    url: applyEnv(String(input?.url ?? fallback.url), env),
    headers: applyEnv(headers, env),
    body: input?.body != null ? applyEnv(String(input.body), env) : fallback.body,
  };
}

/** Execute a local script rule. Scripts are trusted user-authored snippets. */
export function runProxyScript(script: ProxyScript, req: ProxyRequestDraft, env: EnvVars): ProxyScriptRun {
  const logs: string[] = [];
  if (!script || !script.enabled) {
    return { request: req, logs: ['Script nonaktif / tidak ditemukan, dilewati.'], error: 'Script nonaktif' };
  }
  const code = (script.code || '').trim();
  if (!code) return { request: req, logs, error: 'Script kosong' };
  const sandboxConsole = {
    log: (...args: any[]) => logs.push(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ')),
    info: (...args: any[]) => logs.push(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ')),
    warn: (...args: any[]) => logs.push('WARN ' + args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ')),
    error: (...args: any[]) => logs.push('ERROR ' + args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ')),
  };
  try {
    const fn = new Function('req', 'env', 'console', `"use strict";\n${code}`) as (
      req: ProxyRequestDraft,
      env: EnvVars,
      console: typeof sandboxConsole,
    ) => any;
    const raw = fn({ ...req }, { ...env }, sandboxConsole);
    if (raw && typeof (raw as any).then === 'function') {
      return { request: req, logs, error: 'Script harus sinkron (tidak boleh async/Promise).' };
    }
    if (raw == null) return { request: req, logs };
    let nextRequest = req;
    let mock: ProxyMockResponse | undefined;
    const responseRaw = raw.response ?? (raw.statusCode != null && raw.headers != null && raw.body != null ? raw : undefined);
    if (responseRaw && typeof responseRaw === 'object') mock = normalizeMock(responseRaw, env);
    const reqRaw = raw.request ?? raw.req ?? (raw.url != null || raw.method != null ? raw : undefined);
    if (reqRaw && typeof reqRaw === 'object') nextRequest = normalizeRequestShape(reqRaw, req, env);
    return { request: nextRequest, mock, logs };
  } catch (e: any) {
    return { request: req, logs, error: String(e?.message || e) };
  }
}

/**
 * Evaluate all enabled rules in order against an environment-resolved request.
 * Processing stops after `block` or `mock` because no further network effect is possible.
 */
export function evaluateRules(
  rules: ProxyRule[],
  scripts: ProxyScript[],
  env: EnvVars,
  req: ProxyRequestDraft,
): ProxyRuleResult {
  let current: ProxyRequestDraft = { ...req };
  const matched: ProxyMatchedRule[] = [];
  const notes: string[] = [];
  const logs: string[] = [];
  let blocked = false;
  let delayMs = 0;
  let mock: ProxyMockResponse | undefined;

  for (const rawRule of rules || []) {
    const rule = ruleWithEnv(rawRule, env);
    const hit = matchProxyRule(rule, current);
    if (hit == null) continue;
    matched.push({ ruleId: rule.id, name: rule.name, action: rule.action, detail: hit });
    logs.push(`✓ [${rule.name}] cocok (${rule.action}): ${hit}`);

    switch (rule.action) {
      case 'highlight':
        notes.push(`[highlight] ${rule.name} cocok pada ${hit}`);
        break;
      case 'block':
        blocked = true;
        notes.push(`[block] ${rule.name} memblokir request.`);
        logs.push('⛔ Request diblokir; evaluasi rule dihentikan.');
        break;
      case 'redirect': {
        const replacement = rule.replacement || '';
        let nextUrl = replacement;
        if (rule.matchType === 'regex') {
          try {
            nextUrl = current.url.replace(new RegExp(rule.match, 'i'), replacement);
          } catch {
            notes.push(`[redirect] Regex tidak valid pada ${rule.name}`);
            break;
          }
        } else if (rule.matchType === 'wildcard') {
          const replaced = applyWildcardRedirect(rule.match, replacement, current.url);
          if (replaced == null) {
            notes.push(`[redirect] Wildcard tidak match pada ${rule.name}`);
            break;
          }
          nextUrl = replaced;
        } else if (replacement.startsWith('/')) {
          try { nextUrl = new URL(replacement, current.url).toString(); } catch { /* literal */ }
        }
        if (nextUrl) {
          logs.push(`↪ URL: ${current.url} → ${nextUrl}`);
          current = { ...current, url: nextUrl };
        }
        break;
      }
      case 'rewrite-header': {
        const name = (rule.headerName || '').trim();
        if (!name) {
          notes.push(`[rewrite-header] headerName kosong pada ${rule.name}`);
          break;
        }
        let headers: Record<string, string>;
        try { headers = headersFromJson(current.headers); } catch (e: any) {
          notes.push(`[rewrite-header] ${rule.name}: ${e?.message || e}`);
          break;
        }
        for (const k of Object.keys(headers)) {
          if (k.toLowerCase() === name.toLowerCase()) delete headers[k];
        }
        if ((rule.headerValue || '') !== '') headers[name] = rule.headerValue || '';
        current = { ...current, headers: stringifyHeaders(headers) };
        logs.push(`✎ Header ${name}: ${rule.headerValue ? rule.headerValue : '(dihapus)'}`);
        break;
      }
      case 'rewrite-body': {
        const replacement = rule.replacement ?? '';
        let body = current.body || '';
        if (rule.matchType === 'regex') {
          try { body = body.replace(new RegExp(rule.match, 'gi'), replacement); } catch {
            notes.push(`[rewrite-body] Regex tidak valid pada ${rule.name}`);
            break;
          }
        } else {
          body = body.split(rule.match).join(replacement);
        }
        if (body !== current.body) {
          current = { ...current, body };
          logs.push(`✎ Body diubah (${body.length} chars)`);
        } else {
          logs.push('✎ Body tidak berubah (pola tidak ditemukan di body).');
        }
        break;
      }
      case 'mock': {
        let headers = rule.responseHeaders || '';
        if (headers.trim()) {
          try { headers = stringifyHeaders(headersFromJson(headers)); } catch (e: any) {
            notes.push(`[mock] ${rule.name}: ${e?.message || e}`);
          }
        }
        const status = Number(rule.statusCode || 200);
        mock = {
          statusCode: Number.isInteger(status) && status >= 100 && status <= 599 ? status : 200,
          headers,
          body: rule.responseBody ?? '',
        };
        notes.push(`[mock] ${rule.name} mengembalikan respons ${mock.statusCode} ${mock.headers ? 'dengan header' : 'tanpa header'}.`);
        logs.push(`⚡ Mock response ${mock.statusCode} (${mock.body.length} chars); evaluasi rule dihentikan.`);
        break;
      }
      case 'delay': {
        const ms = Math.max(0, Number(rule.delayMs) || 0);
        delayMs += ms;
        logs.push(`⏱ Delay +${ms} ms (total ${delayMs} ms)`);
        break;
      }
      case 'script': {
        const script = (scripts || []).find((s) => s.id === rule.scriptId);
        if (!script) {
          notes.push(`[script] Script untuk ${rule.name} tidak ditemukan.`);
          logs.push('⚠ Script tidak ditemukan, dilewati.');
          break;
        }
        const run = runProxyScript(script, current, env);
        logs.push(...run.logs.map((l) => `[script:${script.name}] ${l}`));
        if (run.error) {
          notes.push(`[script] ${rule.name}: ${run.error}`);
          logs.push(`⚠ Script error: ${run.error}`);
          break;
        }
        if (run.request !== current) {
          logs.push(`✎ Script ${script.name} mengubah request.`);
          current = run.request;
        }
        if (run.mock) {
          mock = run.mock;
          notes.push(`[script] ${script.name} menghasilkan mock response ${run.mock.statusCode}.`);
          logs.push('⚡ Mock response dari script; evaluasi rule dihentikan.');
        }
        break;
      }
    }

    if (blocked || mock) break;
  }

  return { matched, blocked, delayMs, request: current, mock, notes, logs };
}

function isObj(v: unknown): v is Record<string, any> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

export function normalizeRules(raw: unknown): ProxyRule[] {
  const arr = Array.isArray(raw) ? raw : [];
  const out: ProxyRule[] = [];
  for (const item of arr) {
    if (!isObj(item)) continue;
    const action = RULE_ACTIONS.some((a) => a.value === item.action) ? (item.action as ProxyRuleAction) : 'highlight';
    const matchType = RULE_MATCH_TYPES.some((m) => m.value === item.matchType) ? (item.matchType as ProxyRuleMatchType) : 'contains';
    const methods = Array.isArray(item.methods)
      ? item.methods.map((m: any) => String(m).toUpperCase()).filter((m: string) => (RULE_METHODS as string[]).includes(m)) as ProxyRuleMethod[]
      : ['ANY' as ProxyRuleMethod];
    out.push({
      id: String(item.id || newId('rule')),
      name: String(item.name || 'Rule'),
      enabled: item.enabled !== false,
      matchType,
      match: String(item.match ?? ''),
      methods: methods.length ? methods : ['ANY'],
      action,
      headerName: item.headerName != null ? String(item.headerName) : undefined,
      headerValue: item.headerValue != null ? String(item.headerValue) : undefined,
      replacement: item.replacement != null ? String(item.replacement) : undefined,
      statusCode: item.statusCode != null ? Number(item.statusCode) : undefined,
      responseHeaders: item.responseHeaders != null ? String(item.responseHeaders) : undefined,
      responseBody: item.responseBody != null ? String(item.responseBody) : undefined,
      delayMs: item.delayMs != null ? Number(item.delayMs) : undefined,
      scriptId: item.scriptId != null ? String(item.scriptId) : undefined,
      note: item.note != null ? String(item.note) : undefined,
      createdAt: Number(item.createdAt || Date.now()),
    });
  }
  return out;
}

export function normalizeScripts(raw: unknown): ProxyScript[] {
  const arr = Array.isArray(raw) ? raw : [];
  const out: ProxyScript[] = [];
  for (const item of arr) {
    if (!isObj(item)) continue;
    out.push({
      id: String(item.id || newId('script')),
      name: String(item.name || 'Script'),
      description: item.description != null ? String(item.description) : '',
      enabled: item.enabled !== false,
      code: String(item.code ?? SCRIPT_TEMPLATE),
      updatedAt: Number(item.updatedAt || Date.now()),
    });
  }
  return out;
}

export function normalizeFavorites(raw: unknown): ProxyFavorite[] {
  const arr = Array.isArray(raw) ? raw : [];
  const out: ProxyFavorite[] = [];
  for (const item of arr) {
    if (!isObj(item)) continue;
    const url = String(item.url ?? '');
    if (!url) continue;
    out.push({
      id: String(item.id || newId('fav')),
      name: String(item.name || `${String(item.method || 'GET')} ${url}`),
      method: String(item.method || 'GET').toUpperCase(),
      url,
      headers: String(item.headers ?? '{}'),
      body: String(item.body ?? ''),
      note: item.note != null ? String(item.note) : undefined,
      ts: item.ts != null ? Number(item.ts) : undefined,
    });
  }
  return out;
}

export function normalizeEnvRows(raw: unknown): EnvRow[] {
  const arr = Array.isArray(raw) ? raw : [];
  return arr.filter(isObj).map((r) => ({
    id: String(r.id || newId('env')),
    key: String(r.key ?? ''),
    value: String(r.value ?? ''),
  }));
}

export function normalizeSavedRequests(raw: unknown): ProxySavedRequest[] {
  const arr = Array.isArray(raw) ? raw : [];
  const out: ProxySavedRequest[] = [];
  for (const item of arr) {
    if (!isObj(item)) continue;
    const url = String(item.url ?? '');
    if (!url) continue;
    const method = String(item.method || 'GET').toUpperCase();
    out.push({
      id: String(item.id || newId('saved')),
      name: String(item.name || `${method} ${url}`),
      method,
      url,
      headers: String(item.headers ?? '{}'),
      body: String(item.body ?? ''),
      createdAt: Number(item.createdAt || Date.now()),
    });
  }
  return out;
}

export function normalizeHistoryItems(raw: unknown): ProxyHistoryItem[] {
  const arr = Array.isArray(raw) ? raw : [];
  const out: ProxyHistoryItem[] = [];
  for (const item of arr) {
    if (!isObj(item)) continue;
    const url = String(item.url ?? '');
    if (!url) continue;
    out.push({
      id: String(item.id || newId('hist')),
      ts: Number(item.ts || Date.now()),
      method: String(item.method || 'GET').toUpperCase(),
      url,
      status: String(item.status ?? '-'),
      ms: Number(item.ms || 0),
      headers: String(item.headers ?? ''),
      body: String(item.body ?? ''),
      reqHeaders: String(item.reqHeaders ?? '{}'),
      reqBody: String(item.reqBody ?? ''),
    });
  }
  return out;
}

/** Parse an exported bundle or bare array into normalized pieces. */
export function parseProxyBundle(input: unknown): Omit<ProxyBundle, 'app' | 'version' | 'exportedAt'> {
  if (Array.isArray(input)) {
    const items = input as any[];
    if (items.some((x) => isObj(x) && 'matchType' in x)) return { rules: normalizeRules(items) };
    if (items.some((x) => isObj(x) && 'code' in x)) return { scripts: normalizeScripts(items) };
    if (items.some((x) => isObj(x) && ('url' in x || 'method' in x))) return { favorites: normalizeFavorites(items) };
    if (items.some((x) => isObj(x) && 'key' in x)) return { env: normalizeEnvRows(items) };
    return {};
  }
  if (!isObj(input)) throw new Error('Format bundle tidak dikenali');
  const out: Omit<ProxyBundle, 'app' | 'version' | 'exportedAt'> = {};
  if (Array.isArray(input.rules)) out.rules = normalizeRules(input.rules);
  if (Array.isArray(input.scripts)) out.scripts = normalizeScripts(input.scripts);
  if (Array.isArray(input.favorites)) out.favorites = normalizeFavorites(input.favorites);
  if (Array.isArray(input.env)) out.env = normalizeEnvRows(input.env);
  if (!out.rules && !out.scripts && !out.favorites && !out.env) {
    throw new Error('Bundle tidak berisi rules/scripts/favorites/env yang dikenali');
  }
  return out;
}

/** Simple summary helper used by the rules UI header. */
export function summarizeRules(rules: ProxyRule[]): { total: number; enabled: number; invalid: number; byAction: Record<string, number> } {
  const byAction: Record<string, number> = {};
  let enabled = 0;
  let invalid = 0;
  for (const r of rules || []) {
    if (r.enabled !== false) enabled++;
    byAction[r.action] = (byAction[r.action] || 0) + 1;
    if (validateRule(r).length) invalid++;
  }
  return { total: (rules || []).length, enabled, invalid, byAction };
}
