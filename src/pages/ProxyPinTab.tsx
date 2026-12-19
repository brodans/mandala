import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Binary,
  Braces,
  Clock,
  Copy,
  Download,
  Eye,
  Globe2,
  Hash,
  History,
  Link2,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Settings2,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { PageHeader, SectionCard, InfoNote, Chip } from '../components/ui';
import CustomSelect from '../components/CustomSelect';
import ProxyRulesPanel from '../components/ProxyRulesPanel';
import ProxyScriptsPanel from '../components/ProxyScriptsPanel';
import { showAlert, showConfirm } from '../lib/uiDialog';
import {
  applyEnvToRequest,
  b64Decode,
  b64Encode,
  buildCurl,
  buildFetch,
  convertTimestamp,
  copyText,
  decodeJwt,
  digestHex,
  downloadTextFile,
  envRowsToRecord,
  formatJson,
  fromHex,
  missingEnvVars,
  parseCurl,
  parseHeadersJson,
  parseUrlDetails,
  proxyEnvExports,
  simpleDiff,
  testRegex,
  toHex,
  urlDecode,
  urlEncode,
  uuidv4,
  type EnvRow,
  type HashAlgo,
  type ProxyHistoryItem,
  type ProxyRequestDraft,
} from '../lib/proxyTools';
import { exportHar, importHar } from '../lib/proxyHar';
import { runAes, type AesEncoding, type AesMode } from '../lib/proxyCrypto';
import {
  evaluateRules,
  normalizeEnvRows,
  normalizeFavorites,
  normalizeHistoryItems,
  normalizeRules,
  normalizeSavedRequests,
  normalizeScripts,
  parseProxyBundle,
  type ProxyFavorite,
  type ProxyMockResponse,
  type ProxyRule,
  type ProxySavedRequest,
  type ProxyScript,
} from '../lib/proxyRules';

type ToolId = 'proxy' | 'request' | 'history' | 'favorites' | 'rules' | 'scripts' | 'env' | 'encode' | 'hash' | 'aes' | 'timestamp' | 'json' | 'regex' | 'diff' | 'url' | 'jwt' | 'ws' | 'net';
const toolTabs: { id: ToolId; label: string }[] = [
  { id: 'proxy', label: 'Proxy' },
  { id: 'request', label: 'Request' },
  { id: 'history', label: 'History' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'rules', label: 'Rules' },
  { id: 'scripts', label: 'Scripts' },
  { id: 'env', label: 'Env Vars' },
  { id: 'url', label: 'URL Parse' },
  { id: 'encode', label: 'Encode/Decode' },
  { id: 'hash', label: 'Hash' },
  { id: 'aes', label: 'AES Crypto' },
  { id: 'jwt', label: 'JWT' },
  { id: 'timestamp', label: 'Timestamp' },
  { id: 'json', label: 'JSON' },
  { id: 'regex', label: 'Regex' },
  { id: 'diff', label: 'Diff' },
  { id: 'ws', label: 'WebSocket' },
  { id: 'net', label: 'Net Check' },
];

interface ResponseView {
  status: string;
  time: number;
  headers: string;
  body: string;
}

type HistoryStatusFilter = 'all' | '2xx' | '3xx' | '4xx' | '5xx' | 'error';

const historyStatusFilters: { id: HistoryStatusFilter; label: string }[] = [
  { id: 'all', label: 'Semua' },
  { id: '2xx', label: '2xx' },
  { id: '3xx', label: '3xx' },
  { id: '4xx', label: '4xx' },
  { id: '5xx', label: '5xx' },
  { id: 'error', label: 'Error' },
];

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function useLocal<T>(key: string, initial: T, normalize?: (raw: unknown) => T) {
  const [v, setV] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return initial;
      const parsed: unknown = JSON.parse(raw);
      if (normalize) return normalize(parsed);
      if (Array.isArray(initial)) return (Array.isArray(parsed) ? parsed : initial) as T;
      if (isPlainObject(initial) && isPlainObject(parsed)) return { ...initial, ...parsed } as T;
      return parsed as T;
    } catch {
      return initial;
    }
  });
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(v)); } catch {} }, [key, v]);
  return [v, setV] as const;
}

function pickFile(accept: string, onFile: (file: File) => void | Promise<void>, title = 'Import') {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = accept;
  inp.onchange = () => {
    const f = inp.files?.[0];
    if (!f) return;
    Promise.resolve(onFile(f)).catch((e: any) => showAlert(String(e?.message || e), { title }));
  };
  inp.click();
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function statusTone(status: string): string {
  if (status === 'ERROR' || /^5/.test(status)) return 'var(--bad)';
  if (/^4/.test(status)) return 'var(--warn)';
  if (/^2/.test(status)) return 'var(--good)';
  if (/^3/.test(status)) return 'var(--accent)';
  return 'var(--muted)';
}

export default function ProxyPinTab() {
  const [tool, setTool] = useState<ToolId>('proxy');
  const [proxy, setProxy] = useLocal('mandala_proxy_cfg', { enabled: false, host: '127.0.0.1', port: 9090, type: 'HTTP', bypass: 'localhost,127.0.0.1', note: '' });
  const [req, setReq] = useLocal<ProxyRequestDraft>('mandala_proxy_req', {
    method: 'GET',
    url: 'https://httpbin.org/get',
    headers: '{\n  "Accept": "application/json"\n}',
    body: '',
  });
  const [resp, setResp] = useState<ResponseView>({ status: '-', time: 0, headers: '', body: '' });
  const [loadingReq, setLoadingReq] = useState(false);
  const [repeatN, setRepeatN] = useState(1);
  const [repeatDelayMs, setRepeatDelayMs] = useState(0);
  const [repeatSummary, setRepeatSummary] = useState<{ runs: number; ok: number; fail: number; avgMs: number } | null>(null);
  const [history, setHistory] = useLocal<ProxyHistoryItem[]>('mandala_proxy_history', [], (raw) => normalizeHistoryItems(raw).slice(0, 200));
  const [savedReqs, setSavedReqs] = useLocal<ProxySavedRequest[]>('mandala_proxy_saved', [], (raw) => normalizeSavedRequests(raw).slice(0, 200));
  const [favorites, setFavorites] = useLocal<ProxyFavorite[]>('mandala_proxy_favs', [], (raw) => normalizeFavorites(raw).slice(0, 200));
  const [rules, setRules] = useLocal<ProxyRule[]>('mandala_proxy_rules', [], (raw) => normalizeRules(raw).slice(0, 500));
  const [scripts, setScripts] = useLocal<ProxyScript[]>('mandala_proxy_scripts', [], (raw) => normalizeScripts(raw).slice(0, 200));
  const [envRows, setEnvRows] = useLocal<EnvRow[]>('mandala_proxy_env', [{ id: 'env1', key: 'baseUrl', value: 'https://httpbin.org' }], (raw) => normalizeEnvRows(raw));
  const [filter, setFilter] = useState('');
  const [domainFilter, setDomainFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<HistoryStatusFilter>('all');
  const [openHistoryId, setOpenHistoryId] = useState('');
  const [busyId, setBusyId] = useState('');
  const [favQuery, setFavQuery] = useState('');
  const [curlIn, setCurlIn] = useState('');
  const [showCurlImport, setShowCurlImport] = useState(false);

  const [encIn, setEncIn] = useState(''); const [encOut, setEncOut] = useState('');
  const [hashIn, setHashIn] = useState(''); const [hashAlgo, setHashAlgo] = useState<HashAlgo>('SHA-256'); const [hashOut, setHashOut] = useState('');
  const [aesIn, setAesIn] = useState(''); const [aesKey, setAesKey] = useState(''); const [aesIv, setAesIv] = useState('');
  const [aesMode, setAesMode] = useState<AesMode>('AES-GCM');
  const [aesKeyEnc, setAesKeyEnc] = useState<AesEncoding>('hex'); const [aesIvEnc, setAesIvEnc] = useState<AesEncoding>('hex');
  const [aesInEnc, setAesInEnc] = useState<AesEncoding>('base64'); const [aesOutEnc, setAesOutEnc] = useState<AesEncoding>('utf8');
  const [aesAad, setAesAad] = useState(''); const [aesOut, setAesOut] = useState(''); const [aesBusy, setAesBusy] = useState(false);
  const [tsIn, setTsIn] = useState(String(Math.floor(Date.now() / 1000))); const [tsOut, setTsOut] = useState('');
  const [jsonIn, setJsonIn] = useState('{"hello":"mandala","ok":true}'); const [jsonOut, setJsonOut] = useState('');
  const [regexPattern, setRegexPattern] = useState('(\\d+)'); const [regexFlags, setRegexFlags] = useState('g'); const [regexText, setRegexText] = useState('ID 12345 dan 67890'); const [regexOut, setRegexOut] = useState('');
  const [diffA, setDiffA] = useState('foo\nbar\nbaz'); const [diffB, setDiffB] = useState('foo\nbar2\nbaz\nnew');
  const [urlIn, setUrlIn] = useState('https://example.com/path?name=mandala&id=1'); const [urlOut, setUrlOut] = useState('');
  const [jwtIn, setJwtIn] = useState(''); const [jwtOut, setJwtOut] = useState('');
  const [wsUrl, setWsUrl] = useState('wss://echo.websocket.events');
  const [wsMsg, setWsMsg] = useState('hello mandala');
  const [wsLog, setWsLog] = useState<string[]>([]);
  const [wsConnected, setWsConnected] = useState(false);
  const wsRef = (globalThis as any).__mandalaWsRef || ((globalThis as any).__mandalaWsRef = { current: null as WebSocket | null });
  const [netDomain, setNetDomain] = useState('google.com');
  const [netOut, setNetOut] = useState('');
  const [netBusy, setNetBusy] = useState(false);

  const diffRows = useMemo(() => simpleDiff(diffA, diffB), [diffA, diffB]);
  const env = useMemo(() => envRowsToRecord(envRows || []), [envRows]);
  const missingVars = useMemo(() => missingEnvVars(req, env), [req, env]);
  const duplicateEnvKeys = useMemo(() => {
    const seen = new Set<string>();
    const dup = new Set<string>();
    for (const r of envRows || []) {
      const k = (r.key || '').trim();
      if (!k) continue;
      if (seen.has(k)) dup.add(k); else seen.add(k);
    }
    return Array.from(dup);
  }, [envRows]);

  const historyDomains = useMemo(() => {
    const set = new Set<string>();
    for (const h of history || []) {
      try {
        const host = new URL(h.url).hostname;
        if (host) set.add(host);
      } catch {
        // ignore malformed URLs
      }
    }
    return Array.from(set).sort();
  }, [history]);

  const filteredHistory = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return (history || []).filter((h) => {
      if (domainFilter !== 'all') {
        try {
          if (new URL(h.url).hostname !== domainFilter) return false;
        } catch {
          return false;
        }
      }
      if (statusFilter !== 'all') {
        if (statusFilter === 'error') { if (h.status !== 'ERROR') return false; }
        else if (!h.status.startsWith(statusFilter[0])) return false;
      }
      if (q && !`${h.method} ${h.url} ${h.status}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [history, filter, statusFilter, domainFilter]);

  const historyStats = useMemo(() => {
    const list = history || [];
    const errors = list.filter((h) => h.status === 'ERROR' || /^[45]/.test(h.status)).length;
    const ok = list.filter((h) => /^[23]/.test(h.status)).length;
    const avg = list.length ? Math.round(list.reduce((s, h) => s + (Number(h.ms) || 0), 0) / list.length) : 0;
    return { total: list.length, ok, errors, avg };
  }, [history]);

  const filteredFavorites = useMemo(() => {
    const q = favQuery.trim().toLowerCase();
    if (!q) return favorites || [];
    return (favorites || []).filter((f) => `${f.name} ${f.method} ${f.url} ${f.note || ''}`.toLowerCase().includes(q));
  }, [favorites, favQuery]);

  const pushHistory = (item: ProxyHistoryItem) => {
    setHistory((prev) => [item, ...(prev || [])].slice(0, 150));
  };

  const executeRequest = async (draft: ProxyRequestDraft): Promise<ProxyHistoryItem> => {
    const t0 = performance.now();
    const t = Date.now();
    const resolved = applyEnvToRequest(draft, env);
    let item: ProxyHistoryItem;
    try {
      const headers = parseHeadersJson(resolved.headers);
      const init: RequestInit = { method: resolved.method, headers };
      if (!['GET', 'HEAD'].includes(resolved.method)) init.body = resolved.body;
      const r = await fetch(resolved.url, init);
      const text = await r.text();
      const h: string[] = [];
      r.headers.forEach((v, k) => h.push(`${k}: ${v}`));
      item = {
        id: makeId('hist'),
        ts: t,
        method: resolved.method,
        url: resolved.url,
        status: `${r.status} ${r.statusText}`.trim(),
        ms: Math.round(performance.now() - t0),
        headers: h.join('\n') || '(tidak tersedia / dibatasi CORS)',
        body: text.slice(0, 200000),
        reqHeaders: resolved.headers,
        reqBody: resolved.body,
      };
    } catch (e: any) {
      item = {
        id: makeId('hist'),
        ts: t,
        method: resolved.method,
        url: resolved.url,
        status: 'ERROR',
        ms: Math.round(performance.now() - t0),
        headers: '',
        body: String(e?.message || e),
        reqHeaders: resolved.headers,
        reqBody: resolved.body,
      };
    }
    setResp({ status: item.status, time: item.ms, headers: item.headers, body: item.body });
    pushHistory(item);
    return item;
  };

  const sendRequest = async () => {
    setLoadingReq(true);
    setRepeatSummary(null);
    const runs = Math.max(1, Math.min(20, Math.round(Number(repeatN) || 1)));
    const delay = Math.max(0, Math.min(10000, Math.round(Number(repeatDelayMs) || 0)));
    try {
      let ok = 0; let fail = 0; let totalMs = 0;
      for (let i = 0; i < runs; i++) {
        const item = await executeRequest(req);
        totalMs += item.ms || 0;
        if (item.status === 'ERROR' || /^5/.test(item.status)) fail++; else ok++;
        if (i < runs - 1 && delay > 0) await new Promise((r) => setTimeout(r, delay));
      }
      if (runs > 1) setRepeatSummary({ runs, ok, fail, avgMs: Math.round(totalMs / runs) });
    } finally {
      setLoadingReq(false);
    }
  };

  const loadDraft = (draft: ProxyRequestDraft) => {
    setReq({ method: draft.method, url: draft.url, headers: draft.headers || '{}', body: draft.body || '' });
  };

  const openHistoryInComposer = (h: ProxyHistoryItem) => {
    loadDraft(parseHistoryAsDraft(h));
    setResp({ status: h.status, time: h.ms, headers: h.headers, body: h.body });
    setTool('request');
  };

  const replayHistory = async (h: ProxyHistoryItem) => {
    const draft = parseHistoryAsDraft(h);
    setBusyId(h.id);
    loadDraft(draft);
    setTool('request');
    try { await executeRequest(draft); } finally { setBusyId(''); }
  };

  const toggleHistoryFavorite = (h: ProxyHistoryItem) => {
    const existing = (favorites || []).find((f) => f.method === h.method && f.url === h.url);
    if (existing) {
      setFavorites((prev) => (prev || []).filter((f) => f.id !== existing.id));
      return;
    }
    const fav: ProxyFavorite = {
      id: makeId('fav'),
      name: `${h.method} ${h.url}`,
      method: h.method,
      url: h.url,
      headers: h.reqHeaders || '{}',
      body: h.reqBody || '',
      note: '',
      ts: Date.now(),
    };
    setFavorites((prev) => [fav, ...(prev || [])].slice(0, 200));
  };

  const saveRequestToFavorites = () => {
    if (!req.url.trim()) { showAlert('Isi URL request terlebih dahulu.', { title: 'URL Kosong' }); return; }
    const fav: ProxyFavorite = {
      id: makeId('fav'),
      name: `${req.method} ${req.url}`,
      method: req.method,
      url: req.url,
      headers: req.headers || '{}',
      body: req.body || '',
      note: '',
      ts: Date.now(),
    };
    setFavorites((prev) => [fav, ...(prev || [])].slice(0, 200));
    showAlert('Request disimpan ke Favorites (nama & catatan bisa diedit di tab Favorites).', { title: 'Favorites' });
  };

  const importHistoryFile = async (file: File) => {
    const parsed: any = JSON.parse(await file.text());
    const raw = Array.isArray(parsed) ? parsed : parsed?.history;
    const incoming = normalizeHistoryItems(raw);
    if (!incoming.length) throw new Error('Tidak ada item history yang valid di file ini.');
    setHistory((prev) => {
      const have = new Set((prev || []).map((h) => h.id));
      const add = incoming.map((h) => (have.has(h.id) ? { ...h, id: makeId('hist') } : h));
      return [...add, ...(prev || [])].slice(0, 200);
    });
    showAlert(`${incoming.length} item history diimpor.`, { title: 'Import History' });
  };

  const exportHistoryHar = () => {
    const doc = exportHar(filteredHistory);
    downloadTextFile(`mandala-proxy-history-${Date.now()}.har`, JSON.stringify(doc, null, 2), 'application/json');
  };

  const importHistoryHarFile = async (file: File) => {
    const incoming = importHar(await file.text());
    if (!incoming.length) throw new Error('Tidak ada entry HAR yang valid di file ini.');
    setHistory((prev) => [...incoming, ...(prev || [])].slice(0, 200));
    showAlert(`${incoming.length} entry HAR diimpor ke history.`, { title: 'Import HAR' });
  };

  const doAes = async (op: 'encrypt' | 'decrypt') => {
    setAesBusy(true);
    try {
      const out = await runAes(op, {
        input: aesIn,
        key: aesKey,
        iv: aesIv,
        mode: aesMode,
        inputEncoding: aesInEnc,
        keyEncoding: aesKeyEnc,
        ivEncoding: aesIvEnc,
        outputEncoding: aesOutEnc,
        aad: aesMode === 'AES-GCM' ? aesAad : undefined,
      });
      setAesOut(out);
    } catch (e: any) {
      setAesOut('Error: ' + (e?.message || e));
    } finally {
      setAesBusy(false);
    }
  };

  const exportFavorites = () => {
    downloadTextFile(`mandala-proxy-favorites-${Date.now()}.json`, JSON.stringify(filteredFavorites, null, 2));
  };

  const importFavoritesFile = async (file: File) => {
    const parsed = parseProxyBundle(JSON.parse(await file.text()));
    const incoming = parsed.favorites || [];
    if (!incoming.length) throw new Error('Tidak ada favorites yang dikenali di file ini.');
    setFavorites((prev) => {
      const have = new Set((prev || []).map((f) => f.id));
      return [...incoming.filter((f) => !have.has(f.id)), ...(prev || [])].slice(0, 200);
    });
    showAlert(`${incoming.length} favorite diimpor.`, { title: 'Import Favorites' });
  };

  const exportEnv = () => {
    const payload = { app: 'mandala-proxypin', version: 1, exportedAt: new Date().toISOString(), env: envRows };
    downloadTextFile(`mandala-proxipin-env-${Date.now()}.json`, JSON.stringify(payload, null, 2));
  };

  const importEnvFile = async (file: File) => {
    const parsed = parseProxyBundle(JSON.parse(await file.text()));
    const incoming = parsed.env || [];
    if (!incoming.length) throw new Error('Tidak ada variabel env yang dikenali di file ini.');
    setEnvRows((prev) => {
      const list = [...(prev || [])];
      const byKey = new Map(list.map((r, i) => [(r.key || '').trim(), i]));
      for (const row of incoming) {
        const key = (row.key || '').trim();
        if (!key) continue;
        const idx = byKey.get(key);
        if (idx != null) list[idx] = { ...list[idx], value: row.value };
        else { list.push({ ...row, id: makeId('env') }); byKey.set(key, list.length - 1); }
      }
      return list;
    });
    showAlert(`${incoming.length} variabel env diproses.`, { title: 'Import Env' });
  };

  const applyRuleResult = (request: ProxyRequestDraft, mock?: ProxyMockResponse, _logs?: string[]) => {
    loadDraft(request);
    if (mock) {
      setResp({ status: `${mock.statusCode} MOCK`, time: 0, headers: mock.headers, body: mock.body });
      pushHistory({
        id: makeId('hist'),
        ts: Date.now(),
        method: request.method,
        url: request.url,
        status: `${mock.statusCode} MOCK`,
        ms: 0,
        headers: mock.headers,
        body: mock.body,
        reqHeaders: request.headers,
        reqBody: request.body,
      });
    }
    setTool('request');
  };

  const runRulesOnComposer = () => {
    const resolved = applyEnvToRequest(req, env);
    const res = evaluateRules(rules, scripts, env, resolved);
    if (res.blocked) {
      showAlert(`Request diblokir oleh rule:\n${res.notes.join('\n') || '(block)'}`, { title: 'Diblokir Rules' });
      return;
    }
    loadDraft(res.request);
    if (res.mock) {
      setResp({ status: `${res.mock.statusCode} MOCK (rules)`, time: res.delayMs, headers: res.mock.headers, body: res.mock.body });
      pushHistory({
        id: makeId('hist'),
        ts: Date.now(),
        method: res.request.method,
        url: res.request.url,
        status: `${res.mock.statusCode} MOCK`,
        ms: res.delayMs,
        headers: res.mock.headers,
        body: res.mock.body,
        reqHeaders: res.request.headers,
        reqBody: res.request.body,
      });
    } else if (res.matched.length) {
      showAlert(`Request diubah oleh ${res.matched.length} rule:\n${res.logs.slice(0, 12).join('\n')}`, { title: 'Rules Diterapkan' });
    } else {
      showAlert('Tidak ada rule yang cocok dengan request composer.', { title: 'Rules' });
    }
  };

  const applyCurlImport = () => {
    const text = curlIn.trim();
    if (!text) { showAlert('Tempel perintah cURL dulu.', { title: 'Import cURL' }); return; }
    const parsed = parseCurl(text);
    if (!parsed.url) { showAlert('URL tidak ditemukan di perintah cURL.', { title: 'Import cURL' }); return; }
    setReq((r) => ({
      ...r,
      method: parsed.method || r.method,
      url: parsed.url || r.url,
      headers: parsed.headers || r.headers,
      body: parsed.body ?? r.body,
    }));
    setCurlIn('');
    setShowCurlImport(false);
  };

  const doHash = async () => { try { setHashOut(await digestHex(hashAlgo, hashIn)); } catch (e: any) { setHashOut('Error: ' + (e?.message || e)); } };
  const doTs = () => setTsOut(convertTimestamp(tsIn));
  const doJson = () => setJsonOut(formatJson(jsonIn));
  const doRegex = () => setRegexOut(testRegex(regexPattern, regexFlags, regexText));
  const doUrl = () => setUrlOut(parseUrlDetails(urlIn));
  const doJwt = () => setJwtOut(decodeJwt(jwtIn));

  const wsConnect = () => {
    try {
      if (wsRef.current) { try { wsRef.current.close(); } catch {} }
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;
      setWsLog((l) => [`[${new Date().toLocaleTimeString()}] connecting ${wsUrl}`, ...l].slice(0, 200));
      ws.onopen = () => { setWsConnected(true); setWsLog((l) => [`[${new Date().toLocaleTimeString()}] connected`, ...l].slice(0, 200)); };
      ws.onmessage = (ev) => setWsLog((l) => [`[${new Date().toLocaleTimeString()}] <- ${String(ev.data).slice(0, 2000)}`, ...l].slice(0, 200));
      ws.onerror = () => setWsLog((l) => [`[${new Date().toLocaleTimeString()}] error`, ...l].slice(0, 200));
      ws.onclose = () => { setWsConnected(false); setWsLog((l) => [`[${new Date().toLocaleTimeString()}] closed`, ...l].slice(0, 200)); };
    } catch (e: any) { setWsLog((l) => [`[${new Date().toLocaleTimeString()}] ${e?.message || e}`, ...l].slice(0, 200)); }
  };
  const wsSend = () => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== 1) { showAlert('WebSocket belum terhubung.', { title: 'WebSocket' }); return; }
    ws.send(wsMsg);
    setWsLog((l) => [`[${new Date().toLocaleTimeString()}] -> ${wsMsg}`, ...l].slice(0, 200));
  };
  const wsDisconnect = () => { try { wsRef.current?.close(); } catch {} wsRef.current = null; setWsConnected(false); };

  const runNetCheck = async () => {
    setNetBusy(true);
    const lines: string[] = [];
    try {
      const t0 = performance.now();
      const r = await fetch(`https://dns.google/resolve?name=${encodeURIComponent(netDomain)}&type=A`);
      const j: any = await r.json();
      lines.push(`DNS A lookup: ${netDomain}`);
      lines.push(`Status: ${j.Status}  (${Math.round(performance.now() - t0)} ms)`);
      const answers = (j.Answer || []).map((a: any) => `${a.name} ${a.type} ${a.data} TTL=${a.TTL}`);
      lines.push(...(answers.length ? answers : ['(no answer)']));
    } catch (e: any) { lines.push(`DNS error: ${e?.message || e}`); }
    try {
      const t0 = performance.now();
      const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(netDomain)}&type=AAAA`, { headers: { accept: 'application/dns-json' } });
      const j: any = await r.json();
      lines.push('');
      lines.push(`DNS AAAA (Cloudflare DoH): ${Math.round(performance.now() - t0)} ms`);
      const answers = (j.Answer || []).map((a: any) => `${a.name} ${a.type} ${a.data}`);
      lines.push(...(answers.length ? answers : ['(no AAAA)']));
    } catch (e: any) { lines.push(`DoH AAAA error: ${e?.message || e}`); }
    try {
      const t0 = performance.now();
      const r = await fetch(`https://${netDomain.replace(/^https?:\/\//, '')}/`, { method: 'HEAD', mode: 'no-cors' });
      lines.push('');
      lines.push(`HTTPS HEAD (no-cors): ${Math.round(performance.now() - t0)} ms, type=${r.type}`);
    } catch (e: any) { lines.push(`HTTPS check: ${e?.message || e}`); }
    setNetOut(lines.join('\n'));
    setNetBusy(false);
  };

  const respTone = respToneFor(resp.status);

  return (
    <div className="fade-in" style={{ display: 'grid', gap: 16, minWidth: 0 }}>
      <PageHeader
        icon={<Globe2 size={20} />}
        title="ProxyPin Toolbox"
        subtitle="Toolkit network/debug: proxy config, request composer, capture history & inspector, favorites, rules/rewrite/script manager, env vars, parser, encode/hash/JWT/JSON/regex/diff."
        right={<Chip tone="var(--accent)">{rules.length} rule • {scripts.length} script</Chip>}
      />

      <div className="card" style={{ padding: 12 }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {toolTabs.map((t) => <button key={t.id} className={`pill-tab ${tool === t.id ? 'active' : ''}`} onClick={() => setTool(t.id)}>{t.label}</button>)}
        </div>
      </div>

      {tool === 'proxy' && (
        <SectionCard title="Proxy Config" icon={<Settings2 size={16} color="var(--accent)" />} right={<Chip tone={proxy.enabled ? 'var(--good)' : 'var(--muted)'}>{proxy.enabled ? 'Aktif (tersimpan)' : 'Nonaktif'}</Chip>}>
          <div style={{ display: 'grid', gap: 10 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 10 }}>
              <label style={{ display: 'grid', gap: 6 }}><span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700 }}>Host</span><input className="input" value={proxy.host} onChange={(e) => setProxy((p) => ({ ...p, host: e.target.value }))} /></label>
              <label style={{ display: 'grid', gap: 6 }}><span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700 }}>Port</span><input className="input" type="number" value={proxy.port} onChange={(e) => setProxy((p) => ({ ...p, port: Number(e.target.value || 0) }))} /></label>
              <label style={{ display: 'grid', gap: 6 }}><span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700 }}>Type</span><CustomSelect value={proxy.type} onChange={(v) => setProxy((p) => ({ ...p, type: v }))} options={[{ value: 'HTTP', label: 'HTTP' }, { value: 'HTTPS', label: 'HTTPS' }, { value: 'SOCKS5', label: 'SOCKS5' }]} /></label>
            </div>
            <label style={{ display: 'grid', gap: 6 }}><span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700 }}>Bypass / No Proxy</span><input className="input" value={proxy.bypass} onChange={(e) => setProxy((p) => ({ ...p, bypass: e.target.value }))} /></label>
            <label style={{ display: 'grid', gap: 6 }}><span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700 }}>Catatan</span><textarea className="input" style={{ minHeight: 80 }} value={proxy.note} onChange={(e) => setProxy((p) => ({ ...p, note: e.target.value }))} /></label>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className={proxy.enabled ? 'btn-danger' : 'btn-primary'} onClick={() => setProxy((p) => ({ ...p, enabled: !p.enabled }))}>{proxy.enabled ? 'Nonaktifkan' : 'Aktifkan / Simpan'}</button>
              <button className="btn-ghost" onClick={() => copyText(`${proxy.host}:${proxy.port}`)}>Copy Host:Port</button>
              <button className="btn-ghost" onClick={() => copyText(proxyEnvExports(proxy.host, Number(proxy.port), proxy.type))}>Copy Env</button>
            </div>
            <InfoNote>Config proxy disimpan lokal. Untuk capture HTTPS/MITM penuh seperti ProxyPin native, perlu engine proxy native terpisah; toolbox ini fokus pada utilitas network/debug yang stabil di Mandala.</InfoNote>
          </div>
        </SectionCard>
      )}

      {tool === 'request' && (
        <SectionCard title="HTTP Request Composer" icon={<Send size={16} color="var(--accent)" />} right={<Chip tone={loadingReq ? 'var(--warn)' : 'var(--muted)'}>{loadingReq ? 'Loading...' : resp.time ? `${resp.time} ms` : 'Ready'}</Chip>}>
          <div style={{ display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'stretch' }}>
              <div style={{ width: 110, minWidth: 96, flex: '0 0 auto' }}>
                <CustomSelect value={req.method} onChange={(v) => setReq((r) => ({ ...r, method: v }))} options={['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'].map((m) => ({ value: m, label: m }))} />
              </div>
              <input className="input" value={req.url} onChange={(e) => setReq((r) => ({ ...r, url: e.target.value }))} placeholder="https://..." style={{ minWidth: 0, flex: '1 1 220px' }} />
              <button className="btn-primary" onClick={sendRequest} disabled={loadingReq} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, flex: '0 0 auto', minWidth: 96 }}><Play size={14} /> {loadingReq ? 'Sending...' : 'Send'}</button>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'var(--muted)' }}>
                Repeat
                <input className="input" type="number" min={1} max={20} value={repeatN} onChange={(e) => setRepeatN(Math.max(1, Math.min(20, Number(e.target.value) || 1)))} style={{ width: 72, padding: '6px 8px' }} />
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'var(--muted)' }}>
                Delay ms
                <input className="input" type="number" min={0} max={10000} step={100} value={repeatDelayMs} onChange={(e) => setRepeatDelayMs(Math.max(0, Math.min(10000, Number(e.target.value) || 0)))} style={{ width: 88, padding: '6px 8px' }} />
              </label>
              {repeatSummary && <Chip tone={repeatSummary.fail ? 'var(--warn)' : 'var(--good)'}>{repeatSummary.runs}x • OK {repeatSummary.ok} • Fail {repeatSummary.fail} • Avg {repeatSummary.avgMs} ms</Chip>}
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn-ghost" onClick={() => setShowCurlImport((v) => !v)} style={{ padding: '7px 10px', fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}><Link2 size={13} /> {showCurlImport ? 'Tutup Import cURL' : 'Import cURL'}</button>
              <button className="btn-ghost" onClick={runRulesOnComposer} style={{ padding: '7px 10px', fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}><Wand2 size={13} /> Jalankan Rules ({rules.filter((r) => r.enabled !== false).length})</button>
              <button className="btn-ghost" onClick={saveRequestToFavorites} style={{ padding: '7px 10px', fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}>★ Simpan ke Favorites</button>
              <button className="btn-ghost" onClick={() => { if (!req.url.trim()) { showAlert('Isi URL dulu.', { title: 'Simpan Request' }); return; } setSavedReqs((p) => [{ id: makeId('saved'), name: `${req.method} ${req.url}`, method: req.method, url: req.url, headers: req.headers, body: req.body, createdAt: Date.now() }, ...(p || [])].slice(0, 200)); showAlert('Request disimpan di daftar Saved Requests (nama bisa diedit).', { title: 'Saved Requests' }); }} style={{ padding: '7px 10px', fontSize: 11.5 }}>Simpan Request</button>
            </div>
            {showCurlImport && (
              <div className="card-soft" style={{ padding: 10, display: 'grid', gap: 8 }}>
                <textarea className="input" value={curlIn} onChange={(e) => setCurlIn(e.target.value)} placeholder="Tempel perintah cURL di sini, contoh: curl -X POST 'https://httpbin.org/post' -H 'Content-Type: application/json' -d '{&quot;ok&quot;:true}'" style={{ minHeight: 80, fontFamily: 'var(--mono)', fontSize: 11.5 }} />
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button className="btn-primary" onClick={applyCurlImport} style={{ padding: '7px 10px', fontSize: 11.5 }}>Parse & Terapkan cURL</button>
                  <button className="btn-ghost" onClick={() => { setCurlIn(''); setShowCurlImport(false); }} style={{ padding: '7px 10px', fontSize: 11.5 }}>Batal</button>
                </div>
              </div>
            )}
            {missingVars.length > 0 && (
              <div style={{ fontSize: 11.5, color: 'var(--warn)', padding: '6px 10px', borderRadius: 8, border: '1px solid color-mix(in srgb, var(--warn) 35%, transparent)', background: 'color-mix(in srgb, var(--warn) 8%, transparent)' }}>
                Variabel belum terdefinisi: {missingVars.map((v) => `{{${v}}}`).join(', ')} — atur di tab Env Vars.
              </div>
            )}
            <label style={{ display: 'grid', gap: 6 }}><span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700 }}>Headers (JSON)</span><textarea className="input" style={{ minHeight: 90, fontFamily: 'ui-monospace,monospace' }} value={req.headers} onChange={(e) => setReq((r) => ({ ...r, headers: e.target.value }))} /></label>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn-ghost" style={{ padding: '6px 10px', fontSize: 11 }} onClick={() => setReq((r) => ({ ...r, headers: '{\n  "Accept": "application/json"\n}' }))}>Preset JSON</button>
              <button className="btn-ghost" style={{ padding: '6px 10px', fontSize: 11 }} onClick={() => setReq((r) => ({ ...r, headers: '{\n  "Content-Type": "application/json",\n  "Accept": "application/json"\n}' }))}>Preset JSON POST</button>
              <button className="btn-ghost" style={{ padding: '6px 10px', fontSize: 11 }} onClick={() => setReq((r) => ({ ...r, headers: '{}' }))}>Kosongkan</button>
            </div>
            {!['GET', 'HEAD'].includes(req.method) && <label style={{ display: 'grid', gap: 6 }}><span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700 }}>Body</span><textarea className="input" style={{ minHeight: 100, fontFamily: 'ui-monospace,monospace' }} value={req.body} onChange={(e) => setReq((r) => ({ ...r, body: e.target.value }))} /></label>}
            <div className="card-soft" style={{ padding: 12, display: 'grid', gap: 8 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12, color: 'var(--muted)' }}>Status:</span>
                <Chip tone={respTone}>{resp.status}</Chip>
                {resp.time > 0 && <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>{resp.time} ms</span>}
                {resp.body ? <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>{(new Blob([resp.body]).size / 1024).toFixed(1)} KB body</span> : null}
              </div>
              <label style={{ display: 'grid', gap: 6 }}><span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700 }}>Response Headers</span><textarea className="input" readOnly style={{ minHeight: 90, fontFamily: 'ui-monospace,monospace' }} value={resp.headers} /></label>
              <label style={{ display: 'grid', gap: 6 }}><span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700 }}>Response Body</span><textarea className="input" readOnly style={{ minHeight: 180, fontFamily: 'ui-monospace,monospace' }} value={resp.body} /></label>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button className="btn-ghost" onClick={() => copyText(resp.body)} style={{ padding: '8px 10px', display: 'inline-flex', alignItems: 'center', gap: 6 }}><Copy size={14} /> Copy Body</button>
                <button className="btn-ghost" onClick={() => { try { setResp((r) => ({ ...r, body: JSON.stringify(JSON.parse(r.body), null, 2) })); } catch { showAlert('Response body bukan JSON valid.', { title: 'Format JSON' }); } }} style={{ padding: '8px 10px', display: 'inline-flex', alignItems: 'center', gap: 6 }}>Format JSON</button>
                <button className="btn-ghost" onClick={() => downloadTextFile(`response-${Date.now()}.txt`, resp.body || '', 'text/plain')} style={{ padding: '8px 10px', display: 'inline-flex', alignItems: 'center', gap: 6 }}><Download size={14} /> Save Body</button>
                <button className="btn-ghost" onClick={() => copyText(resp.headers)} style={{ padding: '8px 10px', display: 'inline-flex', alignItems: 'center', gap: 6 }}><Copy size={14} /> Copy Headers</button>
                <button className="btn-ghost" onClick={() => copyText(buildCurl(applyEnvToRequest(req, env)))} style={{ padding: '8px 10px', display: 'inline-flex', alignItems: 'center', gap: 6 }}><Copy size={14} /> Copy cURL</button>
                <button className="btn-ghost" onClick={() => copyText(buildFetch(applyEnvToRequest(req, env)))} style={{ padding: '8px 10px', display: 'inline-flex', alignItems: 'center', gap: 6 }}><Copy size={14} /> Copy Fetch</button>
              </div>
            </div>
          </div>
          {savedReqs.length > 0 && (
            <div className="card-soft" style={{ padding: 10, display: 'grid', gap: 8, marginTop: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--text)' }}>Saved Requests ({savedReqs.length})</div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button className="btn-ghost" style={{ padding: '5px 8px', fontSize: 11 }} onClick={() => downloadTextFile(`mandala-proxy-saved-${Date.now()}.json`, JSON.stringify(savedReqs, null, 2))}>Export</button>
                  <button className="btn-ghost" style={{ padding: '5px 8px', fontSize: 11 }} onClick={() => pickFile('application/json,.json', async (f) => {
                    const arr = JSON.parse(await f.text());
                    const incoming = normalizeSavedRequests(Array.isArray(arr) ? arr : arr?.saved);
                    if (!incoming.length) throw new Error('Format harus array saved request');
                    setSavedReqs((p) => [...incoming, ...(p || [])].slice(0, 200));
                    showAlert(`${incoming.length} request diimpor.`, { title: 'Import Saved' });
                  }, 'Import Saved')}>Import</button>
                </div>
              </div>
              {savedReqs.slice(0, 30).map((it) => (
                <div key={it.id} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <input
                    className="input"
                    value={it.name}
                    onChange={(e) => setSavedReqs((p) => (p || []).map((x) => (x.id === it.id ? { ...x, name: e.target.value } : x)))}
                    style={{ fontSize: 11.5, padding: '6px 8px', minWidth: 0, flex: '1 1 180px' }}
                    title={`${it.method} ${it.url}`}
                  />
                  <button className="btn-ghost" style={{ padding: '6px 8px', fontSize: 11 }} onClick={() => { loadDraft({ method: it.method, url: it.url, headers: it.headers || '{}', body: it.body || '' }); setTool('request'); }}>Buka</button>
                  <button className="btn-ghost" style={{ padding: '6px 8px', fontSize: 11, color: 'var(--bad)' }} onClick={() => setSavedReqs((p) => (p || []).filter((x) => x.id !== it.id))}>Hapus</button>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      )}

      {tool === 'history' && (
        <SectionCard
          title="Capture History"
          icon={<History size={16} color="var(--accent)" />}
          right={
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn-ghost" onClick={() => downloadTextFile(`mandala-proxy-history-${Date.now()}.json`, JSON.stringify(filteredHistory, null, 2))} style={{ padding: '7px 10px', display: 'inline-flex', alignItems: 'center', gap: 6 }}><Download size={14} /> JSON</button>
              <button className="btn-ghost" onClick={exportHistoryHar} style={{ padding: '7px 10px', display: 'inline-flex', alignItems: 'center', gap: 6 }}><Download size={14} /> HAR</button>
              <button className="btn-ghost" onClick={() => pickFile('application/json,.json', importHistoryFile, 'Import History')} style={{ padding: '7px 10px', display: 'inline-flex', alignItems: 'center', gap: 6 }}><Upload size={14} /> Import</button>
              <button className="btn-ghost" onClick={() => pickFile('.har,application/json,.json', importHistoryHarFile, 'Import HAR')} style={{ padding: '7px 10px', display: 'inline-flex', alignItems: 'center', gap: 6 }}><Upload size={14} /> Import HAR</button>
              <button className="btn-ghost" onClick={async () => { const ok = await showConfirm('Hapus semua history request?', { title: 'Hapus History', confirmText: 'Hapus', cancelText: 'Batal', tone: 'danger' }); if (ok) { setHistory([]); setOpenHistoryId(''); } }} style={{ padding: '7px 10px', display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--bad)' }}><Trash2 size={14} /> Clear</button>
            </div>
          }
        >
          <div style={{ display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <Chip tone="var(--accent)">{historyStats.total} total</Chip>
              <Chip tone="var(--good)">{historyStats.ok} sukses</Chip>
              <Chip tone={historyStats.errors ? 'var(--bad)' : 'var(--muted)'}>{historyStats.errors} error</Chip>
              <Chip tone="var(--muted)">avg {historyStats.avg} ms</Chip>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 8 }}>
              <div style={{ position: 'relative' }}>
                <Search size={14} style={{ position: 'absolute', left: 10, top: 11, color: 'var(--muted)' }} />
                <input className="input" placeholder="Filter history (method/url/status)..." value={filter} onChange={(e) => setFilter(e.target.value)} style={{ paddingLeft: 30 }} />
              </div>
              <CustomSelect value={domainFilter} onChange={setDomainFilter} options={[{ value: 'all', label: `Semua Domain (${historyDomains.length})` }, ...historyDomains.map((d) => ({ value: d, label: d }))]} />
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                {historyStatusFilters.map((sf) => (
                  <button key={sf.id} className={`chip ${statusFilter === sf.id ? 'active' : ''}`} style={{ cursor: 'pointer', color: statusFilter === sf.id ? 'var(--accent)' : 'var(--muted)' }} onClick={() => setStatusFilter(sf.id)}>{sf.label}</button>
                ))}
                <span style={{ fontSize: 11.5, color: 'var(--muted)', alignSelf: 'center', marginLeft: 4 }}>{filteredHistory.length} ditampilkan</span>
              </div>
            </div>
            {filteredHistory.length === 0 ? <div style={{ color: 'var(--muted)', fontSize: 13, padding: 12 }}>{history.length === 0 ? 'Belum ada history. Kirim request dari tab Request.' : 'Tidak ada history yang cocok dengan filter.'}</div> : (
              <div style={{ display: 'grid', gap: 8 }}>
                {filteredHistory.slice(0, 60).map((h) => {
                  const isOpen = openHistoryId === h.id;
                  const isFav = (favorites || []).some((f) => f.method === h.method && f.url === h.url);
                  return (
                    <div key={h.id} className="card-soft" style={{ padding: 10, display: 'grid', gap: 8 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'flex-start' }}>
                        <button style={{ all: 'unset', cursor: 'pointer', display: 'block', minWidth: 0, flex: '1 1 220px' }} onClick={() => openHistoryInComposer(h)} title="Buka di Composer">
                          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                            <span style={{ fontSize: 11, fontWeight: 900, color: 'var(--accent)', fontFamily: 'var(--mono)' }}>{h.method}</span>
                            <Chip tone={statusTone(h.status)}>{h.status}</Chip>
                            <span style={{ fontSize: 11, color: 'var(--muted)' }}>{h.ms} ms</span>
                          </div>
                          <div style={{ fontWeight: 700, color: 'var(--text)', fontSize: 12, wordBreak: 'break-all', marginTop: 4 }}>{h.url}</div>
                          <div style={{ fontSize: 10.5, color: 'var(--muted2)', marginTop: 3 }}>{new Date(h.ts).toLocaleString()}</div>
                        </button>
                        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                          <button className="btn-ghost" style={{ padding: '5px 8px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }} disabled={busyId === h.id} onClick={() => replayHistory(h)}><RotateCcw size={12} /> {busyId === h.id ? '...' : 'Replay'}</button>
                          <button className="btn-ghost" style={{ padding: '5px 8px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }} onClick={() => setOpenHistoryId(isOpen ? '' : h.id)}><Eye size={12} /> {isOpen ? 'Tutup' : 'Detail'}</button>
                          <button className="btn-ghost" style={{ padding: '5px 8px', fontSize: 11, color: isFav ? 'var(--good)' : undefined }} onClick={() => toggleHistoryFavorite(h)}>★ {isFav ? 'Tersimpan' : 'Favorite'}</button>
                          <button className="btn-ghost" style={{ padding: '5px 8px', fontSize: 11 }} onClick={() => copyText(buildCurl({ method: h.method, url: h.url, headers: h.reqHeaders || '{}', body: h.reqBody || '' }))}>cURL</button>
                          <button className="btn-ghost" style={{ padding: '5px 8px', fontSize: 11, color: 'var(--bad)' }} onClick={() => { setHistory((p) => (p || []).filter((x) => x.id !== h.id)); if (isOpen) setOpenHistoryId(''); }}><Trash2 size={12} /></button>
                        </div>
                      </div>
                      {isOpen && (
                        <div className="card-soft" style={{ padding: 10, display: 'grid', gap: 8 }}>
                          <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))' }}>
                            <label style={{ display: 'grid', gap: 5 }}>
                              <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)' }}>Request Headers</span>
                              <textarea className="input" readOnly value={h.reqHeaders || '{}'} style={{ minHeight: 84, fontFamily: 'var(--mono)', fontSize: 11 }} />
                            </label>
                            <label style={{ display: 'grid', gap: 5 }}>
                              <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)' }}>Response Headers</span>
                              <textarea className="input" readOnly value={h.headers || '(kosong)'} style={{ minHeight: 84, fontFamily: 'var(--mono)', fontSize: 11 }} />
                            </label>
                          </div>
                          <label style={{ display: 'grid', gap: 5 }}>
                            <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)' }}>Request Body</span>
                            <textarea className="input" readOnly value={h.reqBody || '(kosong)'} style={{ minHeight: 64, fontFamily: 'var(--mono)', fontSize: 11 }} />
                          </label>
                          <label style={{ display: 'grid', gap: 5 }}>
                            <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)' }}>Response Body ({h.body.length} chars)</span>
                            <textarea className="input" readOnly value={h.body || '(kosong)'} style={{ minHeight: 110, fontFamily: 'var(--mono)', fontSize: 11 }} />
                          </label>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <button className="btn-ghost" style={{ padding: '5px 8px', fontSize: 11 }} onClick={() => copyText(h.reqHeaders || '{}')}>Copy Req Headers</button>
                            <button className="btn-ghost" style={{ padding: '5px 8px', fontSize: 11 }} onClick={() => copyText(h.reqBody || '')}>Copy Req Body</button>
                            <button className="btn-ghost" style={{ padding: '5px 8px', fontSize: 11 }} onClick={() => copyText(h.headers || '')}>Copy Resp Headers</button>
                            <button className="btn-ghost" style={{ padding: '5px 8px', fontSize: 11 }} onClick={() => copyText(h.body || '')}>Copy Resp Body</button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            <InfoNote>History menyimpan hingga 150 request terakhir (termasuk mock response dari rules). Klik item untuk membuka di Composer, gunakan Replay untuk mengirim ulang, Detail untuk inspector request/response, serta Export/Import JSON, HAR 1.2, dan filter domain untuk backup/investigasi.</InfoNote>
          </div>
        </SectionCard>
      )}

      {tool === 'favorites' && (
        <SectionCard
          title="Favorites"
          icon={<History size={16} color="var(--accent)" />}
          right={
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn-ghost" onClick={() => { if (!req.url.trim()) { showAlert('Isi URL di Request Composer dulu.', { title: 'Favorites' }); return; } saveRequestToFavorites(); }} style={{ padding: '7px 10px', display: 'inline-flex', alignItems: 'center', gap: 6 }}><Plus size={14} /> Dari Composer</button>
              <button className="btn-ghost" onClick={exportFavorites} style={{ padding: '7px 10px', display: 'inline-flex', alignItems: 'center', gap: 6 }}><Download size={14} /> Export</button>
              <button className="btn-ghost" onClick={() => pickFile('application/json,.json', importFavoritesFile, 'Import Favorites')} style={{ padding: '7px 10px', display: 'inline-flex', alignItems: 'center', gap: 6 }}><Upload size={14} /> Import</button>
              <button className="btn-ghost" onClick={async () => { const ok = await showConfirm('Hapus semua favorite?', { title: 'Hapus Favorites', confirmText: 'Hapus', cancelText: 'Batal', tone: 'danger' }); if (ok) setFavorites([]); }} style={{ padding: '7px 10px', display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--bad)' }}><Trash2 size={14} /> Clear</button>
            </div>
          }
        >
          <div style={{ display: 'grid', gap: 10 }}>
            <div style={{ position: 'relative' }}>
              <Search size={14} style={{ position: 'absolute', left: 10, top: 11, color: 'var(--muted)' }} />
              <input className="input" value={favQuery} onChange={(e) => setFavQuery(e.target.value)} placeholder="Cari favorite (nama/url/catatan)..." style={{ paddingLeft: 30 }} />
            </div>
            {filteredFavorites.length === 0 ? <div style={{ color: 'var(--muted)', fontSize: 13, padding: 12 }}>{favorites.length === 0 ? 'Belum ada favorite. Simpan dari Composer atau dari History.' : 'Tidak ada favorite yang cocok.'}</div> : filteredFavorites.map((it) => (
              <div key={it.id} className="card-soft" style={{ padding: 10, display: 'grid', gap: 8 }}>
                <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))' }}>
                  <label style={{ display: 'grid', gap: 4 }}>
                    <span style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--muted)' }}>Nama</span>
                    <input
                      className="input"
                      value={it.name}
                      onChange={(e) => setFavorites((p) => (p || []).map((x) => (x.id === it.id ? { ...x, name: e.target.value } : x)))}
                      style={{ fontSize: 12, fontWeight: 700 }}
                    />
                  </label>
                  <label style={{ display: 'grid', gap: 4 }}>
                    <span style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--muted)' }}>Catatan / Tag</span>
                    <input
                      className="input"
                      value={it.note || ''}
                      onChange={(e) => setFavorites((p) => (p || []).map((x) => (x.id === it.id ? { ...x, note: e.target.value } : x)))}
                      placeholder="contoh: API produksi, butuh token..."
                      style={{ fontSize: 12 }}
                    />
                  </label>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <div style={{ fontSize: 11.5, color: 'var(--muted)', fontFamily: 'var(--mono)', wordBreak: 'break-all', minWidth: 0 }}>
                    <b style={{ color: 'var(--accent)' }}>{it.method}</b> {it.url}
                  </div>
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                    <button className="btn-ghost" style={{ padding: '6px 8px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }} onClick={() => { loadDraft(it); setTool('request'); }}><Send size={12} /> Buka</button>
                    <button className="btn-ghost" style={{ padding: '6px 8px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }} disabled={busyId === it.id} onClick={async () => { setBusyId(it.id); loadDraft(it); setTool('request'); try { await executeRequest(it); } finally { setBusyId(''); } }}><RotateCcw size={12} /> {busyId === it.id ? '...' : 'Replay'}</button>
                    <button className="btn-ghost" style={{ padding: '6px 8px', fontSize: 11 }} onClick={() => copyText(buildCurl(it))}>cURL</button>
                    <button className="btn-ghost" style={{ padding: '6px 8px', fontSize: 11, color: 'var(--bad)' }} onClick={() => setFavorites((p) => (p || []).filter((x) => x.id !== it.id))}>Hapus</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {tool === 'rules' && (
        <ProxyRulesPanel
          rules={rules}
          setRules={setRules}
          scripts={scripts}
          setScripts={setScripts}
          env={env}
          req={req}
          onApply={applyRuleResult}
          onOpenScripts={() => setTool('scripts')}
        />
      )}

      {tool === 'scripts' && (
        <ProxyScriptsPanel
          scripts={scripts}
          setScripts={setScripts}
          rules={rules}
          env={env}
          req={req}
          onApply={applyRuleResult}
          onOpenRules={() => setTool('rules')}
        />
      )}

      {tool === 'env' && (
        <SectionCard title="Environment Variables" icon={<Settings2 size={16} color="var(--accent)" />} right={
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn-ghost" onClick={() => setEnvRows((p) => [...(p || []), { id: makeId('env'), key: '', value: '' }])} style={{ padding: '7px 10px' }}>+ Tambah Variabel</button>
            <button className="btn-ghost" onClick={exportEnv} style={{ padding: '7px 10px', display: 'inline-flex', alignItems: 'center', gap: 6 }}><Download size={14} /> Export</button>
            <button className="btn-ghost" onClick={() => pickFile('application/json,.json', importEnvFile, 'Import Env')} style={{ padding: '7px 10px', display: 'inline-flex', alignItems: 'center', gap: 6 }}><Upload size={14} /> Import</button>
            <button className="btn-ghost" onClick={() => setEnvRows([{ id: 'env1', key: 'baseUrl', value: 'https://httpbin.org' }])} style={{ padding: '7px 10px' }}>Reset</button>
          </div>
        }>
          <div style={{ display: 'grid', gap: 10 }}>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>Gunakan placeholder <code style={{ color: 'var(--accent)' }}>{'{{nama}}'}</code> di URL, headers, body, atau nilai rule/script env. Variabel disubstitusi otomatis saat request dikirim / Copy cURL / Copy Fetch / Rules.</div>
            {duplicateEnvKeys.length > 0 && <div style={{ fontSize: 11.5, color: 'var(--warn)' }}>Nama variabel duplikat (nilai terakhir dipakai): {duplicateEnvKeys.join(', ')}</div>}
            {(envRows || []).length === 0 ? <div style={{ color: 'var(--muted)', fontSize: 13, padding: 12 }}>Belum ada variabel. Klik “+ Tambah Variabel”.</div> : (envRows || []).map((row) => (
              <div key={row.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(90px, 1fr) minmax(120px, 1.6fr) auto', gap: 8, alignItems: 'center' }}>
                <input className="input" value={row.key} placeholder="nama" onChange={(e) => setEnvRows((p) => (p || []).map((x) => (x.id === row.id ? { ...x, key: e.target.value } : x)))} />
                <input className="input" value={row.value} placeholder="nilai" onChange={(e) => setEnvRows((p) => (p || []).map((x) => (x.id === row.id ? { ...x, value: e.target.value } : x)))} />
                <button className="btn-ghost" style={{ padding: '8px 10px', color: 'var(--bad)' }} onClick={() => setEnvRows((p) => (p || []).filter((x) => x.id !== row.id))}><Trash2 size={14} /></button>
              </div>
            ))}
            <InfoNote>Variabel disimpan lokal di perangkat. Cocok untuk base URL, API key, atau token yang sering dipakai ulang. Export/Import mendukung bundle JSON.</InfoNote>
          </div>
        </SectionCard>
      )}

      {tool === 'url' && (
        <SectionCard title="URL Parser" icon={<Link2 size={16} color="var(--accent)" />}>
          <div style={{ display: 'grid', gap: 10 }}>
            <input className="input" value={urlIn} onChange={(e) => setUrlIn(e.target.value)} placeholder="https://..." />
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn-primary" onClick={doUrl}>Parse URL</button>
              <button className="btn-ghost" onClick={() => { try { const u = new URL(urlIn); setUrlIn(u.origin + u.pathname); } catch (e: any) { showAlert(String(e?.message || e), { title: 'URL' }); } }}>Strip Query</button>
              <button className="btn-ghost" onClick={() => copyText(urlOut)}><Copy size={14} /> Copy</button>
            </div>
            <textarea className="input" readOnly style={{ minHeight: 180, fontFamily: 'ui-monospace,monospace' }} value={urlOut} />
          </div>
        </SectionCard>
      )}

      {tool === 'encode' && (
        <SectionCard title="Encode / Decode" icon={<Binary size={16} color="var(--accent)" />}>
          <div style={{ display: 'grid', gap: 10 }}>
            <textarea className="input" style={{ minHeight: 120, fontFamily: 'ui-monospace,monospace' }} value={encIn} onChange={(e) => setEncIn(e.target.value)} placeholder="Input..." />
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn-ghost" onClick={() => setEncOut(b64Encode(encIn))}>Base64 Encode</button>
              <button className="btn-ghost" onClick={() => setEncOut(b64Decode(encIn))}>Base64 Decode</button>
              <button className="btn-ghost" onClick={() => setEncOut(urlEncode(encIn))}>URL Encode</button>
              <button className="btn-ghost" onClick={() => setEncOut(urlDecode(encIn))}>URL Decode</button>
              <button className="btn-ghost" onClick={() => setEncOut(toHex(encIn))}>To Hex</button>
              <button className="btn-ghost" onClick={() => setEncOut(fromHex(encIn))}>From Hex</button>
            </div>
            <textarea className="input" readOnly style={{ minHeight: 120, fontFamily: 'ui-monospace,monospace' }} value={encOut} placeholder="Output..." />
            <div><button className="btn-ghost" onClick={() => copyText(encOut)} style={{ padding: '8px 10px', display: 'inline-flex', alignItems: 'center', gap: 6 }}><Copy size={14} /> Copy Output</button></div>
          </div>
        </SectionCard>
      )}

      {tool === 'hash' && (
        <SectionCard title="Hash" icon={<Hash size={16} color="var(--accent)" />}>
          <div style={{ display: 'grid', gap: 10 }}>
            <textarea className="input" style={{ minHeight: 100, fontFamily: 'ui-monospace,monospace' }} value={hashIn} onChange={(e) => setHashIn(e.target.value)} placeholder="Text to hash..." />
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <div style={{ width: 180 }}><CustomSelect value={hashAlgo} onChange={(v) => setHashAlgo(v as HashAlgo)} options={['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'].map((x) => ({ value: x, label: x }))} /></div>
              <button className="btn-primary" onClick={doHash}>Generate Hash</button>
              <button className="btn-ghost" onClick={() => copyText(hashOut)}><Copy size={14} /> Copy</button>
              <button className="btn-ghost" onClick={() => setHashOut(uuidv4())}><Wand2 size={14} /> UUID v4</button>
            </div>
            <input className="input" readOnly value={hashOut} style={{ fontFamily: 'ui-monospace,monospace' }} placeholder="Hash output..." />
          </div>
        </SectionCard>
      )}

      {tool === 'aes' && (
        <SectionCard title="AES Encrypt / Decrypt (WebCrypto)" icon={<Binary size={16} color="var(--accent)" />} right={<Chip tone="var(--muted)">GCM • CBC • CTR</Chip>}>
          <div style={{ display: 'grid', gap: 10 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 170px), 1fr))', gap: 10 }}>
              <label style={{ display: 'grid', gap: 5 }}><span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700 }}>Mode</span><CustomSelect value={aesMode} onChange={(v) => setAesMode(v as AesMode)} options={[{ value: 'AES-GCM', label: 'AES-GCM' }, { value: 'AES-CBC', label: 'AES-CBC' }, { value: 'AES-CTR', label: 'AES-CTR' }]} /></label>
              <label style={{ display: 'grid', gap: 5 }}><span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700 }}>Format Key</span><CustomSelect value={aesKeyEnc} onChange={(v) => setAesKeyEnc(v as AesEncoding)} options={[{ value: 'utf8', label: 'UTF-8' }, { value: 'hex', label: 'Hex' }, { value: 'base64', label: 'Base64' }]} /></label>
              <label style={{ display: 'grid', gap: 5 }}><span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700 }}>Format IV/Counter</span><CustomSelect value={aesIvEnc} onChange={(v) => setAesIvEnc(v as AesEncoding)} options={[{ value: 'utf8', label: 'UTF-8' }, { value: 'hex', label: 'Hex' }, { value: 'base64', label: 'Base64' }]} /></label>
              <label style={{ display: 'grid', gap: 5 }}><span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700 }}>Format Input</span><CustomSelect value={aesInEnc} onChange={(v) => setAesInEnc(v as AesEncoding)} options={[{ value: 'utf8', label: 'UTF-8' }, { value: 'base64', label: 'Base64' }, { value: 'hex', label: 'Hex' }]} /></label>
              <label style={{ display: 'grid', gap: 5 }}><span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700 }}>Format Output</span><CustomSelect value={aesOutEnc} onChange={(v) => setAesOutEnc(v as AesEncoding)} options={[{ value: 'utf8', label: 'UTF-8' }, { value: 'base64', label: 'Base64' }, { value: 'hex', label: 'Hex' }]} /></label>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: 10 }}>
              <label style={{ display: 'grid', gap: 5 }}><span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700 }}>Key (16/24/32 byte)</span><input className="input" style={{ fontFamily: 'var(--mono)' }} value={aesKey} onChange={(e) => setAesKey(e.target.value)} placeholder="hex/base64/utf8 key" /></label>
              <label style={{ display: 'grid', gap: 5 }}><span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700 }}>IV / Counter</span><input className="input" style={{ fontFamily: 'var(--mono)' }} value={aesIv} onChange={(e) => setAesIv(e.target.value)} placeholder="GCM: 12 byte • CBC/CTR: 16 byte" /></label>
            </div>
            {aesMode === 'AES-GCM' && (
              <label style={{ display: 'grid', gap: 5 }}><span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700 }}>AAD (opsional, UTF-8)</span><input className="input" value={aesAad} onChange={(e) => setAesAad(e.target.value)} placeholder="Additional authenticated data" /></label>
            )}
            <label style={{ display: 'grid', gap: 5 }}><span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700 }}>Input Ciphertext / Plaintext</span><textarea className="input" style={{ minHeight: 100, fontFamily: 'var(--mono)' }} value={aesIn} onChange={(e) => setAesIn(e.target.value)} placeholder="Tempel payload di sini..." /></label>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn-primary" disabled={aesBusy} onClick={() => doAes('decrypt')}>{aesBusy ? 'Memproses...' : 'Decrypt'}</button>
              <button className="btn-ghost" disabled={aesBusy} onClick={() => doAes('encrypt')}>Encrypt</button>
              <button className="btn-ghost" onClick={() => copyText(aesOut)}><Copy size={14} /> Copy</button>
              <button className="btn-ghost" onClick={() => { setAesIn(''); setAesOut(''); }}>Clear</button>
            </div>
            <textarea className="input" readOnly style={{ minHeight: 120, fontFamily: 'var(--mono)' }} value={aesOut} placeholder="Hasil..." />
            <InfoNote>Dekripsi/enkripsi berjalan lokal memakai WebCrypto (tidak mengirim key/payload ke server). AES-GCM memakai tag 128-bit; AES-CBC memakai padding PKCS#7; AES-CTR memakai panjang counter 128-bit.</InfoNote>
          </div>
        </SectionCard>
      )}

      {tool === 'jwt' && (
        <SectionCard title="JWT Decode" icon={<Braces size={16} color="var(--accent)" />}>
          <div style={{ display: 'grid', gap: 10 }}>
            <textarea className="input" style={{ minHeight: 100, fontFamily: 'ui-monospace,monospace' }} value={jwtIn} onChange={(e) => setJwtIn(e.target.value)} placeholder="Paste JWT token..." />
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn-primary" onClick={doJwt}>Decode JWT</button>
              <button className="btn-ghost" onClick={() => copyText(jwtOut)}><Copy size={14} /> Copy</button>
            </div>
            <textarea className="input" readOnly style={{ minHeight: 180, fontFamily: 'ui-monospace,monospace' }} value={jwtOut} placeholder="Decoded header/payload..." />
            <InfoNote>Decode lokal (tanpa kirim token ke server). Signature tidak diverifikasi.</InfoNote>
          </div>
        </SectionCard>
      )}

      {tool === 'timestamp' && (
        <SectionCard title="Timestamp Converter" icon={<Clock size={16} color="var(--accent)" />}>
          <div style={{ display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input className="input" style={{ flex: '1 1 220px' }} value={tsIn} onChange={(e) => setTsIn(e.target.value)} placeholder="Unix seconds/ms..." />
              <button className="btn-ghost" onClick={() => setTsIn(String(Math.floor(Date.now() / 1000)))}><RefreshCw size={14} /> Now</button>
              <button className="btn-primary" onClick={doTs}>Convert</button>
            </div>
            <textarea className="input" readOnly style={{ minHeight: 120, fontFamily: 'ui-monospace,monospace' }} value={tsOut} placeholder="Hasil konversi..." />
          </div>
        </SectionCard>
      )}

      {tool === 'json' && (
        <SectionCard title="JSON Formatter / Validator" icon={<Braces size={16} color="var(--accent)" />}>
          <div style={{ display: 'grid', gap: 10 }}>
            <textarea className="input" style={{ minHeight: 160, fontFamily: 'ui-monospace,monospace' }} value={jsonIn} onChange={(e) => setJsonIn(e.target.value)} />
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn-primary" onClick={doJson}>Format / Validate</button>
              <button className="btn-ghost" onClick={() => { try { setJsonIn(JSON.stringify(JSON.parse(jsonIn))); } catch (e: any) { showAlert('JSON tidak valid: ' + (e?.message || e), { title: 'JSON' }); } }}>Minify</button>
              <button className="btn-ghost" onClick={() => copyText(jsonOut)}><Copy size={14} /> Copy</button>
            </div>
            <textarea className="input" readOnly style={{ minHeight: 180, fontFamily: 'ui-monospace,monospace' }} value={jsonOut} />
          </div>
        </SectionCard>
      )}

      {tool === 'regex' && (
        <SectionCard title="Regex Tester" icon={<Search size={16} color="var(--accent)" />}>
          <div style={{ display: 'grid', gap: 10 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 100px auto', gap: 8 }}>
              <input className="input" value={regexPattern} onChange={(e) => setRegexPattern(e.target.value)} placeholder="Pattern" />
              <input className="input" value={regexFlags} onChange={(e) => setRegexFlags(e.target.value)} placeholder="Flags (gim)" />
              <button className="btn-primary" onClick={doRegex}>Test</button>
            </div>
            <textarea className="input" style={{ minHeight: 110, fontFamily: 'ui-monospace,monospace' }} value={regexText} onChange={(e) => setRegexText(e.target.value)} placeholder="Text..." />
            <textarea className="input" readOnly style={{ minHeight: 140, fontFamily: 'ui-monospace,monospace' }} value={regexOut} placeholder="Matches..." />
          </div>
        </SectionCard>
      )}

      {tool === 'diff' && (
        <SectionCard title="Text Diff (line)" icon={<ArrowLeftRight size={16} color="var(--accent)" />}>
          <div style={{ display: 'grid', gap: 10 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: 10 }}>
              <textarea className="input" style={{ minHeight: 160, fontFamily: 'ui-monospace,monospace' }} value={diffA} onChange={(e) => setDiffA(e.target.value)} placeholder="Text A" />
              <textarea className="input" style={{ minHeight: 160, fontFamily: 'ui-monospace,monospace' }} value={diffB} onChange={(e) => setDiffB(e.target.value)} placeholder="Text B" />
            </div>
            <div className="card-soft" style={{ padding: 10, maxHeight: 260, overflow: 'auto', fontFamily: 'ui-monospace,monospace', fontSize: 12, lineHeight: 1.7 }}>
              {diffRows.map((r, i) => (<div key={i} style={{ whiteSpace: 'pre-wrap', color: r.t === 'add' ? 'var(--good)' : r.t === 'del' ? 'var(--bad)' : 'var(--muted)' }}>{r.t === 'add' ? '+ ' : r.t === 'del' ? '- ' : '  '}{r.l}</div>))}
            </div>
          </div>
        </SectionCard>
      )}

      {tool === 'ws' && (
        <SectionCard title="WebSocket Tester" icon={<Link2 size={16} color="var(--accent)" />} right={<Chip tone={wsConnected ? 'var(--good)' : 'var(--muted)'}>{wsConnected ? 'Connected' : 'Disconnected'}</Chip>}>
          <div style={{ display: 'grid', gap: 10 }}>
            <input className="input" value={wsUrl} onChange={(e) => setWsUrl(e.target.value)} placeholder="wss://..." />
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn-primary" onClick={wsConnect}>Connect</button>
              <button className="btn-ghost" onClick={wsDisconnect}>Disconnect</button>
              <button className="btn-ghost" onClick={() => setWsLog([])}>Clear Log</button>
            </div>
            <textarea className="input" style={{ minHeight: 80, fontFamily: 'ui-monospace,monospace' }} value={wsMsg} onChange={(e) => setWsMsg(e.target.value)} placeholder="Message..." />
            <button className="btn-ghost" onClick={wsSend} style={{ width: 'fit-content' }}>Send Message</button>
            <div className="card-soft" style={{ padding: 10, maxHeight: 240, overflow: 'auto', fontFamily: 'ui-monospace,monospace', fontSize: 12, lineHeight: 1.7 }}>
              {wsLog.length === 0 ? <div style={{ color: 'var(--muted)' }}>Belum ada log.</div> : wsLog.map((l, i) => <div key={i} style={{ whiteSpace: 'pre-wrap', color: 'var(--text)' }}>{l}</div>)}
            </div>
          </div>
        </SectionCard>
      )}

      {tool === 'net' && (
        <SectionCard title="Network Check (DNS/HTTPS)" icon={<Globe2 size={16} color="var(--accent)" />} right={<Chip tone={netBusy ? 'var(--warn)' : 'var(--muted)'}>{netBusy ? 'Checking...' : 'Ready'}</Chip>}>
          <div style={{ display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input className="input" style={{ flex: '1 1 220px' }} value={netDomain} onChange={(e) => setNetDomain(e.target.value)} placeholder="domain.com" />
              <button className="btn-primary" onClick={runNetCheck} disabled={netBusy}>{netBusy ? 'Checking...' : 'Check'}</button>
              <button className="btn-ghost" onClick={() => copyText(netOut)}>Copy</button>
            </div>
            <textarea className="input" readOnly style={{ minHeight: 220, fontFamily: 'ui-monospace,monospace' }} value={netOut} placeholder="Hasil DNS/HTTPS check..." />
            <InfoNote>Cek DNS (Google DoH + Cloudflare DoH) dan HTTPS HEAD timing. Berguna untuk troubleshooting jaringan/proxy.</InfoNote>
          </div>
        </SectionCard>
      )}

    </div>
  );
}

function respToneFor(status: string): string {
  if (!status || status === '-') return 'var(--muted)';
  if (status.includes('MOCK')) return 'var(--accent)';
  if (status === 'ERROR' || /^5/.test(status)) return 'var(--bad)';
  if (/^4/.test(status)) return 'var(--warn)';
  if (/^2/.test(status)) return 'var(--good)';
  return 'var(--accent)';
}

function parseHistoryAsDraft(h: ProxyHistoryItem): ProxyRequestDraft {
  return { method: h.method, url: h.url, headers: h.reqHeaders || '{}', body: h.reqBody || '' };
}
