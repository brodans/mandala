import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Binary, Braces, Clock, Copy, Download, Globe2, Hash, History, Link2, Play, RefreshCw, Search, Send, Settings2, Trash2, Wand2 } from 'lucide-react';
import { PageHeader, SectionCard, InfoNote, Chip } from '../components/ui';
import CustomSelect from '../components/CustomSelect';
import { showAlert } from '../lib/uiDialog';
import {
  b64Decode,
  b64Encode,
  buildCurl,
  buildFetch,
  applyEnvToRequest,
  envRowsToRecord,
  missingEnvVars,
  type EnvRow,
  convertTimestamp,
  copyText,
  decodeJwt,
  digestHex,
  formatJson,
  fromHex,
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
  type HashAlgo,
  type ProxyHistoryItem,
} from '../lib/proxyTools';

type ToolId = 'proxy' | 'request' | 'history' | 'favorites' | 'rules' | 'env' | 'encode' | 'hash' | 'timestamp' | 'json' | 'regex' | 'diff' | 'url' | 'jwt' | 'ws' | 'net';
const toolTabs: { id: ToolId; label: string }[] = [
  { id: 'proxy', label: 'Proxy' },
  { id: 'request', label: 'Request' },
  { id: 'history', label: 'History' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'rules', label: 'Rules' },
  { id: 'env', label: 'Env Vars' },
  { id: 'url', label: 'URL Parse' },
  { id: 'encode', label: 'Encode/Decode' },
  { id: 'hash', label: 'Hash' },
  { id: 'jwt', label: 'JWT' },
  { id: 'timestamp', label: 'Timestamp' },
  { id: 'json', label: 'JSON' },
  { id: 'regex', label: 'Regex' },
  { id: 'diff', label: 'Diff' },
  { id: 'ws', label: 'WebSocket' },
  { id: 'net', label: 'Net Check' },
];

function useLocal<T>(key: string, initial: T) {
  const [v, setV] = useState<T>(() => {
    try {
      const r = localStorage.getItem(key);
      return r ? { ...(initial as any), ...JSON.parse(r) } : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(v)); } catch {} }, [key, v]);
  return [v, setV] as const;
}

export default function ProxyPinTab() {
  const [tool, setTool] = useState<ToolId>('proxy');
  const [proxy, setProxy] = useLocal('mandala_proxy_cfg', { enabled:false, host:'127.0.0.1', port:9090, type:'HTTP', bypass:'localhost,127.0.0.1', note:'' });
  const [req, setReq] = useLocal('mandala_proxy_req', { method:'GET', url:'https://httpbin.org/get', headers:'{\n  "Accept": "application/json"\n}', body:'' });
  const [resp, setResp] = useState<{status:string; time:number; headers:string; body:string}>({status:'-', time:0, headers:'', body:''});
  const [loadingReq, setLoadingReq] = useState(false);
  const [history, setHistory] = useLocal<ProxyHistoryItem[]>('mandala_proxy_history', [] as any);
  const [savedReqs, setSavedReqs] = useLocal<any[]>('mandala_proxy_saved', [] as any);
  const [favorites, setFavorites] = useLocal<any[]>('mandala_proxy_favs', [] as any);
  const [rules, setRules] = useLocal<any[]>('mandala_proxy_rules', [] as any);
  const [envRows, setEnvRows] = useLocal<EnvRow[]>('mandala_proxy_env', [{ id: 'env1', key: 'baseUrl', value: 'https://httpbin.org' }] as any);
  const [filter, setFilter] = useState('');

  const [encIn, setEncIn] = useState(''); const [encOut, setEncOut] = useState('');
  const [hashIn, setHashIn] = useState(''); const [hashAlgo, setHashAlgo] = useState<HashAlgo>('SHA-256'); const [hashOut, setHashOut] = useState('');
  const [tsIn, setTsIn] = useState(String(Math.floor(Date.now()/1000))); const [tsOut, setTsOut] = useState('');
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
  const filteredHistory = useMemo(() => history.filter(h => !filter || `${h.method} ${h.url} ${h.status}`.toLowerCase().includes(filter.toLowerCase())), [history, filter]);

  const sendRequest = async () => {
    setLoadingReq(true);
    const t0 = performance.now();
    const resolved = applyEnvToRequest(req, env);
    try {
      const headers = parseHeadersJson(resolved.headers);
      const init: RequestInit = { method: resolved.method, headers };
      if (!['GET','HEAD'].includes(resolved.method)) init.body = resolved.body;
      const r = await fetch(resolved.url, init);
      const text = await r.text();
      const h: string[] = [];
      r.headers.forEach((v,k)=>h.push(`${k}: ${v}`));
      const next = { status: `${r.status} ${r.statusText}`, time: Math.round(performance.now()-t0), headers: h.join('\n') || '(tidak tersedia / dibatasi CORS)', body: text.slice(0, 200000) };
      setResp(next);
      setHistory(prev => [{ id: String(Date.now())+Math.random(), ts: Date.now(), method:resolved.method, url:resolved.url, status: next.status, ms: next.time, headers: next.headers, body: next.body, reqHeaders:resolved.headers, reqBody:resolved.body }, ...(prev||[])].slice(0,100) as any);
    } catch (e:any) {
      const err = { status: 'ERROR', time: Math.round(performance.now()-t0), headers: '', body: String(e?.message || e) };
      setResp(err);
      setHistory(prev => [{ id: String(Date.now())+Math.random(), ts: Date.now(), method:resolved.method, url:resolved.url, status: err.status, ms: err.time, headers:'', body: err.body, reqHeaders:resolved.headers, reqBody:resolved.body }, ...(prev||[])].slice(0,100) as any);
    } finally { setLoadingReq(false); }
  };

  const doHash = async () => { try { setHashOut(await digestHex(hashAlgo, hashIn)); } catch (e:any) { setHashOut('Error: ' + (e?.message||e)); } };
  const doTs = () => setTsOut(convertTimestamp(tsIn));
  const doJson = () => setJsonOut(formatJson(jsonIn));
  const doRegex = () => setRegexOut(testRegex(regexPattern, regexFlags, regexText));
  const doUrl = () => setUrlOut(parseUrlDetails(urlIn));
  const doJwt = () => setJwtOut(decodeJwt(jwtIn));

  const exportHistory = () => {
    const blob = new Blob([JSON.stringify(history, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `mandala-proxy-history-${Date.now()}.json`; a.click(); URL.revokeObjectURL(a.href);
  };

  const wsConnect = () => {
    try {
      if (wsRef.current) { try { wsRef.current.close(); } catch {} }
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;
      setWsLog(l => [`[${new Date().toLocaleTimeString()}] connecting ${wsUrl}`, ...l].slice(0,200));
      ws.onopen = () => { setWsConnected(true); setWsLog(l => [`[${new Date().toLocaleTimeString()}] connected`, ...l].slice(0,200)); };
      ws.onmessage = (ev) => setWsLog(l => [`[${new Date().toLocaleTimeString()}] <- ${String(ev.data).slice(0,2000)}`, ...l].slice(0,200));
      ws.onerror = () => setWsLog(l => [`[${new Date().toLocaleTimeString()}] error`, ...l].slice(0,200));
      ws.onclose = () => { setWsConnected(false); setWsLog(l => [`[${new Date().toLocaleTimeString()}] closed`, ...l].slice(0,200)); };
    } catch (e:any) { setWsLog(l => [`[${new Date().toLocaleTimeString()}] ${e?.message||e}`, ...l].slice(0,200)); }
  };
  const wsSend = () => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== 1) { showAlert('WebSocket belum terhubung.', { title:'WebSocket' }); return; }
    ws.send(wsMsg);
    setWsLog(l => [`[${new Date().toLocaleTimeString()}] -> ${wsMsg}`, ...l].slice(0,200));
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
      lines.push(`Status: ${j.Status}  (${Math.round(performance.now()-t0)} ms)`);
      const answers = (j.Answer||[]).map((a:any)=>`${a.name} ${a.type} ${a.data} TTL=${a.TTL}`);
      lines.push(...(answers.length?answers:['(no answer)']));
    } catch (e:any) { lines.push(`DNS error: ${e?.message||e}`); }
    try {
      const t0 = performance.now();
      const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(netDomain)}&type=AAAA`, { headers: { 'accept':'application/dns-json' } });
      const j: any = await r.json();
      lines.push('');
      lines.push(`DNS AAAA (Cloudflare DoH): ${Math.round(performance.now()-t0)} ms`);
      const answers = (j.Answer||[]).map((a:any)=>`${a.name} ${a.type} ${a.data}`);
      lines.push(...(answers.length?answers:['(no AAAA)']));
    } catch (e:any) { lines.push(`DoH AAAA error: ${e?.message||e}`); }
    try {
      const t0 = performance.now();
      const r = await fetch(`https://${netDomain.replace(/^https?:\/\//,'')}/`, { method:'HEAD', mode:'no-cors' });
      lines.push('');
      lines.push(`HTTPS HEAD (no-cors): ${Math.round(performance.now()-t0)} ms, type=${r.type}`);
    } catch (e:any) { lines.push(`HTTPS check: ${e?.message||e}`); }
    setNetOut(lines.join('\n'));
    setNetBusy(false);
  };

  return (
    <div className="fade-in" style={{ display:'grid', gap: 16, minWidth: 0 }}>
      <PageHeader icon={<Globe2 size={20} />} title="ProxyPin Toolbox" subtitle="Toolkit network/debug (proxy config, request composer, history, parser, encode/hash/JWT/JSON/regex/diff) — praktis dan stabil." right={<Chip tone="var(--accent)">Tools</Chip>} />

      <div className="card" style={{ padding: 12 }}>
        <div style={{ display:'flex', gap: 8, flexWrap:'wrap' }}>
          {toolTabs.map(t => <button key={t.id} className={`pill-tab ${tool===t.id ? 'active' : ''}`} onClick={() => setTool(t.id)}>{t.label}</button>)}
        </div>
      </div>

      {tool === 'proxy' && (
        <SectionCard title="Proxy Config" icon={<Settings2 size={16} color="var(--accent)" />} right={<Chip tone={proxy.enabled ? 'var(--good)' : 'var(--muted)'}>{proxy.enabled ? 'Aktif (tersimpan)' : 'Nonaktif'}</Chip>}>
          <div style={{ display:'grid', gap: 10 }}>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(min(100%,220px),1fr))', gap: 10 }}>
              <label style={{ display:'grid', gap: 6 }}><span style={{ fontSize:12, color:'var(--muted)', fontWeight:700 }}>Host</span><input className="input" value={proxy.host} onChange={e=>setProxy(p=>({...p, host:e.target.value}))} /></label>
              <label style={{ display:'grid', gap: 6 }}><span style={{ fontSize:12, color:'var(--muted)', fontWeight:700 }}>Port</span><input className="input" type="number" value={proxy.port} onChange={e=>setProxy(p=>({...p, port:Number(e.target.value||0)}))} /></label>
              <label style={{ display:'grid', gap: 6 }}><span style={{ fontSize:12, color:'var(--muted)', fontWeight:700 }}>Type</span><CustomSelect value={proxy.type} onChange={v=>setProxy(p=>({...p, type:v}))} options={[{value:'HTTP',label:'HTTP'},{value:'HTTPS',label:'HTTPS'},{value:'SOCKS5',label:'SOCKS5'}]} /></label>
            </div>
            <label style={{ display:'grid', gap: 6 }}><span style={{ fontSize:12, color:'var(--muted)', fontWeight:700 }}>Bypass / No Proxy</span><input className="input" value={proxy.bypass} onChange={e=>setProxy(p=>({...p, bypass:e.target.value}))} /></label>
            <label style={{ display:'grid', gap: 6 }}><span style={{ fontSize:12, color:'var(--muted)', fontWeight:700 }}>Catatan</span><textarea className="input" style={{ minHeight: 80 }} value={proxy.note} onChange={e=>setProxy(p=>({...p, note:e.target.value}))} /></label>
            <div style={{ display:'flex', gap: 8, flexWrap:'wrap' }}>
              <button className={proxy.enabled ? 'btn-danger' : 'btn-primary'} onClick={()=>setProxy(p=>({...p, enabled:!p.enabled}))}>{proxy.enabled ? 'Nonaktifkan' : 'Aktifkan / Simpan'}</button>
              <button className="btn-ghost" onClick={()=>copyText(`${proxy.host}:${proxy.port}`)}>Copy Host:Port</button>
              <button className="btn-ghost" onClick={()=>copyText(proxyEnvExports(proxy.host, Number(proxy.port), proxy.type))}>Copy Env</button>
            </div>
            <InfoNote>Config proxy disimpan lokal. Untuk capture HTTPS/MITM penuh seperti ProxyPin native, perlu engine proxy native terpisah; toolbox ini fokus pada utilitas network/debug yang stabil di Mandala.</InfoNote>
          </div>
        </SectionCard>
      )}

      {tool === 'request' && (
        <SectionCard title="HTTP Request Composer" icon={<Send size={16} color="var(--accent)" />} right={<Chip tone={loadingReq ? 'var(--warn)' : 'var(--muted)'}>{loadingReq ? 'Loading...' : resp.time ? `${resp.time} ms` : 'Ready'}</Chip>}>
          <div style={{ display:'grid', gap: 10 }}>
            <div style={{ display:'grid', gridTemplateColumns:'140px 1fr auto', gap: 8 }}>
              <CustomSelect value={req.method} onChange={v=>setReq(r=>({...r, method:v}))} options={['GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS'].map(m=>({value:m,label:m}))} />
              <input className="input" value={req.url} onChange={e=>setReq(r=>({...r, url:e.target.value}))} placeholder="https://..." />
              <button className="btn-primary" onClick={sendRequest} disabled={loadingReq} style={{ display:'inline-flex', alignItems:'center', gap: 6 }}><Play size={14}/> Send</button>
            </div>
            {missingVars.length > 0 && (
              <div style={{ fontSize: 11.5, color: 'var(--warn)', padding: '6px 10px', borderRadius: 8, border: '1px solid color-mix(in srgb, var(--warn) 35%, transparent)', background: 'color-mix(in srgb, var(--warn) 8%, transparent)' }}>
                Variabel belum terdefinisi: {missingVars.map((v) => `{{${v}}}`).join(', ')} — atur di tab Env Vars.
              </div>
            )}
            <label style={{ display:'grid', gap: 6 }}><span style={{ fontSize:12, color:'var(--muted)', fontWeight:700 }}>Headers (JSON)</span><textarea className="input" style={{ minHeight: 90, fontFamily:'ui-monospace,monospace' }} value={req.headers} onChange={e=>setReq(r=>({...r, headers:e.target.value}))} /></label>
            <div style={{ display:'flex', gap: 8, flexWrap:'wrap' }}>
              <button className="btn-ghost" style={{ padding:'6px 10px', fontSize:11 }} onClick={()=>setReq(r=>({...r, headers:'{\n  "Accept": "application/json"\n}'}))}>Preset JSON</button>
              <button className="btn-ghost" style={{ padding:'6px 10px', fontSize:11 }} onClick={()=>setReq(r=>({...r, headers:'{\n  "Content-Type": "application/json",\n  "Accept": "application/json"\n}'}))}>Preset JSON POST</button>
              <button className="btn-ghost" style={{ padding:'6px 10px', fontSize:11 }} onClick={()=>setReq(r=>({...r, headers:'{}'}))}>Kosongkan</button>
            </div>
            {!['GET','HEAD'].includes(req.method) && <label style={{ display:'grid', gap: 6 }}><span style={{ fontSize:12, color:'var(--muted)', fontWeight:700 }}>Body</span><textarea className="input" style={{ minHeight: 100, fontFamily:'ui-monospace,monospace' }} value={req.body} onChange={e=>setReq(r=>({...r, body:e.target.value}))} /></label>}
            <div className="card-soft" style={{ padding: 12, display:'grid', gap: 8 }}>
              <div style={{ fontSize:12, color:'var(--muted)' }}>Status: <b style={{ color:'var(--text)' }}>{resp.status}</b></div>
              <label style={{ display:'grid', gap: 6 }}><span style={{ fontSize:12, color:'var(--muted)', fontWeight:700 }}>Response Headers</span><textarea className="input" readOnly style={{ minHeight: 90, fontFamily:'ui-monospace,monospace' }} value={resp.headers} /></label>
              <label style={{ display:'grid', gap: 6 }}><span style={{ fontSize:12, color:'var(--muted)', fontWeight:700 }}>Response Body</span><textarea className="input" readOnly style={{ minHeight: 180, fontFamily:'ui-monospace,monospace' }} value={resp.body} /></label>
              <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
                <button className="btn-ghost" onClick={()=>copyText(resp.body)} style={{ padding:'8px 10px', display:'inline-flex', alignItems:'center', gap: 6 }}><Copy size={14}/> Copy Body</button>
                <button className="btn-ghost" onClick={()=>{ try { setResp(r=>({...r, body: JSON.stringify(JSON.parse(r.body), null, 2)})); } catch { showAlert('Response body bukan JSON valid.', { title:'Format JSON' }); } }} style={{ padding:'8px 10px', display:'inline-flex', alignItems:'center', gap: 6 }}>Format JSON</button>
                <button className="btn-ghost" onClick={()=>copyText(resp.headers)} style={{ padding:'8px 10px', display:'inline-flex', alignItems:'center', gap: 6 }}><Copy size={14}/> Copy Headers</button>
                <button className="btn-ghost" onClick={()=>copyText(buildCurl(applyEnvToRequest(req, env)))} style={{ padding:'8px 10px', display:'inline-flex', alignItems:'center', gap: 6 }}><Copy size={14}/> Copy cURL</button>
                <button className="btn-ghost" onClick={()=>copyText(buildFetch(applyEnvToRequest(req, env)))} style={{ padding:'8px 10px', display:'inline-flex', alignItems:'center', gap: 6 }}><Copy size={14}/> Copy Fetch</button>
              <button className="btn-ghost" onClick={()=>{ const name = prompt('Nama request:') || `${req.method} ${req.url}`; setSavedReqs((p:any[])=>[{id:String(Date.now()),name,method:req.method,url:req.url,headers:req.headers,body:req.body},...(p||[])].slice(0,100)); }} style={{ padding:'8px 10px', display:'inline-flex', alignItems:'center', gap: 6 }}>Simpan Request</button>
              <button className="btn-ghost" onClick={()=>{ const t = prompt('Tempel perintah cURL:'); if(!t) return; const parsed = parseCurl(t); setReq(r=>({...r, method: parsed.method || r.method, url: parsed.url || r.url, headers: parsed.headers || r.headers, body: parsed.body || r.body })); }} style={{ padding:'8px 10px', display:'inline-flex', alignItems:'center', gap: 6 }}>Import cURL</button>
              </div>
            </div>
          </div>
          {savedReqs.length > 0 && (
            <div className="card-soft" style={{ padding: 10, display:'grid', gap: 8 }}>
              <div style={{ display:'flex', justifyContent:'space-between', gap:8, alignItems:'center', flexWrap:'wrap' }}>
                <div style={{ fontSize:12, fontWeight:800, color:'var(--text)' }}>Saved Requests ({savedReqs.length})</div>
                <div style={{ display:'flex', gap:6, flexWrap:'wrap' }}>
                  <button className="btn-ghost" style={{ padding:'5px 8px', fontSize:11 }} onClick={()=>{ const blob = new Blob([JSON.stringify(savedReqs, null, 2)], { type:'application/json' }); const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=`mandala-proxy-saved-${Date.now()}.json`; a.click(); URL.revokeObjectURL(a.href); }}>Export</button>
                  <button className="btn-ghost" style={{ padding:'5px 8px', fontSize:11 }} onClick={()=>{ const inp=document.createElement('input'); inp.type='file'; inp.accept='application/json'; inp.onchange=async()=>{ const f=inp.files?.[0]; if(!f) return; try { const arr=JSON.parse(await f.text()); if(!Array.isArray(arr)) throw new Error('Format harus array'); setSavedReqs((p:any[])=>[...arr, ...(p||[])].slice(0,200)); showAlert(`${arr.length} request diimpor.`, { title:'Import Saved' }); } catch(e:any){ showAlert('Import gagal: '+(e?.message||e), { title:'Import Saved' }); } }; inp.click(); }}>Import</button>
                </div>
              </div>
              {savedReqs.slice(0,20).map((it:any)=>(
                <div key={it.id} style={{ display:'flex', gap:8, alignItems:'center', justifyContent:'space-between', flexWrap:'wrap' }}>
                  <button className="btn-ghost" style={{ padding:'6px 8px', fontSize:11 }} onClick={()=>setReq({method:it.method,url:it.url,headers:it.headers||'{}',body:it.body||''})}>{it.name}</button>
                  <button className="btn-ghost" style={{ padding:'6px 8px', fontSize:11, color:'var(--bad)' }} onClick={()=>setSavedReqs((p:any[])=>p.filter(x=>x.id!==it.id))}>Hapus</button>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      )}

      {tool === 'history' && (
        <SectionCard title="Request History" icon={<History size={16} color="var(--accent)" />} right={<div style={{display:'flex',gap:8, flexWrap:'wrap'}}><button className="btn-ghost" onClick={exportHistory} style={{ padding:'7px 10px' }}><Download size={14}/> Export</button><button className="btn-ghost" onClick={()=>setHistory([] as any)} style={{ padding:'7px 10px' }}><Trash2 size={14}/> Clear</button></div>}>
          <div style={{ display:'grid', gap: 10 }}>
            <input className="input" placeholder="Filter history..." value={filter} onChange={e=>setFilter(e.target.value)} />
            {filteredHistory.length === 0 ? <div style={{ color:'var(--muted)', fontSize:13, padding:12 }}>Belum ada history.</div> : (
              <div style={{ display:'grid', gap: 8 }}>
                {filteredHistory.slice(0,50).map(h => (
                  <div key={h.id} className="card-soft" style={{ padding: 10 }}>
                    <button style={{ all:'unset', cursor:'pointer', display:'block', width:'100%' }} onClick={() => { setReq(r=>({...r, method:h.method, url:h.url, headers:h.reqHeaders || r.headers, body:h.reqBody || ''})); setResp({status:h.status,time:h.ms,headers:h.headers,body:h.body}); setTool('request'); }}>
                      <div style={{ display:'flex', justifyContent:'space-between', gap:8, flexWrap:'wrap' }}>
                        <div style={{ fontWeight:800, color:'var(--text)', fontSize:12 }}><span style={{ color:'var(--accent)' }}>{h.method}</span> <span style={{ wordBreak:'break-all' }}>{h.url}</span></div>
                        <div style={{ fontSize:11, color:'var(--muted)' }}>{h.status} • {h.ms}ms</div>
                      </div>
                      <div style={{ fontSize:11, color:'var(--muted2)', marginTop:4 }}>{new Date(h.ts).toLocaleString()}</div>
                    </button>
                    <div style={{ marginTop:8 }}>
                      <button className="btn-ghost" style={{ padding:'6px 8px', fontSize:11 }} onClick={()=>setFavorites((p:any[])=>[{id:String(Date.now()),name:`${h.method} ${h.url}`,method:h.method,url:h.url,headers:h.reqHeaders||'{}',body:h.reqBody||''},...(p||[])].slice(0,100))}>★ Favorite</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </SectionCard>
      )}

      {tool === 'favorites' && (
        <SectionCard title="Favorites" icon={<History size={16} color="var(--accent)" />} right={<button className="btn-ghost" onClick={()=>setFavorites([] as any)} style={{ padding:'7px 10px' }}><Trash2 size={14}/> Clear</button>}>
          <div style={{ display:'grid', gap: 8 }}>
            {favorites.length === 0 ? <div style={{ color:'var(--muted)', fontSize:13, padding:12 }}>Belum ada favorite.</div> : favorites.map((it:any)=>(
              <div key={it.id} className="card-soft" style={{ padding:10, display:'flex', justifyContent:'space-between', gap:8, flexWrap:'wrap', alignItems:'center' }}>
                <button className="btn-ghost" style={{ padding:'6px 8px', fontSize:11, textAlign:'left' }} onClick={()=>{ setReq({method:it.method,url:it.url,headers:it.headers||'{}',body:it.body||''}); setTool('request'); }}>{it.name || `${it.method} ${it.url}`}</button>
                <button className="btn-ghost" style={{ padding:'6px 8px', fontSize:11, color:'var(--bad)' }} onClick={()=>setFavorites((p:any[])=>p.filter(x=>x.id!==it.id))}>Hapus</button>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {tool === 'rules' && (
        <SectionCard title="Rules / Rewrite (Local Manager)" icon={<Settings2 size={16} color="var(--accent)" />} right={<button className="btn-ghost" onClick={()=>setRules((p:any[])=>[{id:String(Date.now()),enabled:true,name:'Rule baru',match:'example.com',action:'highlight'},...(p||[])])} style={{ padding:'7px 10px' }}>+ Tambah Rule</button>}>
          <div style={{ display:'grid', gap: 10 }}>
            {rules.length === 0 ? <div style={{ color:'var(--muted)', fontSize:13, padding:12 }}>Belum ada rule. Tambahkan rule untuk manajemen filter/rewrite lokal.</div> : rules.map((r:any)=>(
              <div key={r.id} className="card-soft" style={{ padding:10, display:'grid', gap:8 }}>
                <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
                  <input className="input" value={r.name} onChange={e=>setRules((p:any[])=>p.map(x=>x.id===r.id?{...x,name:e.target.value}:x))} placeholder="Nama rule" />
                  <input className="input" value={r.match} onChange={e=>setRules((p:any[])=>p.map(x=>x.id===r.id?{...x,match:e.target.value}:x))} placeholder="Match (domain/path)" />
                </div>
                <div style={{ display:'flex', gap:8, flexWrap:'wrap', alignItems:'center' }}>
                  <select className="input" style={{ width:180 }} value={r.action||'highlight'} onChange={e=>setRules((p:any[])=>p.map(x=>x.id===r.id?{...x,action:e.target.value}:x))}>
                    <option value="highlight">Highlight</option>
                    <option value="block">Block (mark)</option>
                    <option value="rewrite-header">Rewrite Header (note)</option>
                    <option value="mock">Mock Response (note)</option>
                  </select>
                  <button className={`chip ${r.enabled!==false?'':'muted'}`} style={{ cursor:'pointer' }} onClick={()=>setRules((p:any[])=>p.map(x=>x.id===r.id?{...x,enabled:!(x.enabled!==false)}:x))}>{r.enabled!==false?'Enabled':'Disabled'}</button>
                  <button className="btn-ghost" style={{ padding:'6px 8px', color:'var(--bad)' }} onClick={()=>setRules((p:any[])=>p.filter(x=>x.id!==r.id))}>Hapus</button>
                </div>
              </div>
            ))}
            <InfoNote>Manager rule lokal untuk workflow ProxyPin (filter/rewrite/mock planning). Eksekusi intercept traffic nyata butuh engine proxy native Android terpisah.</InfoNote>
          </div>
        </SectionCard>
      )}

      {tool === 'env' && (
        <SectionCard title="Environment Variables" icon={<Settings2 size={16} color="var(--accent)" />} right={<div style={{ display:'flex', gap:8, flexWrap:'wrap' }}><button className="btn-ghost" onClick={()=>setEnvRows((p:EnvRow[])=>[...(p||[]), { id:String(Date.now()), key:'', value:'' }])} style={{ padding:'7px 10px' }}>+ Tambah Variabel</button><button className="btn-ghost" onClick={()=>setEnvRows([{ id:'env1', key:'baseUrl', value:'https://httpbin.org' }])} style={{ padding:'7px 10px' }}>Reset</button></div>}>
          <div style={{ display:'grid', gap: 10 }}>
            <div style={{ fontSize: 12, color:'var(--muted)' }}>Gunakan placeholder <code style={{ color:'var(--accent)' }}>{'{{nama}}'}</code> di URL, headers, atau body request. Variabel akan disubstitusi otomatis saat request dikirim / Copy cURL / Copy Fetch.</div>
            {(envRows || []).length === 0 ? <div style={{ color:'var(--muted)', fontSize:13, padding:12 }}>Belum ada variabel. Klik “+ Tambah Variabel”.</div> : (envRows || []).map((row) => (
              <div key={row.id} style={{ display:'grid', gridTemplateColumns:'minmax(100px,1fr) minmax(140px,1.6fr) auto', gap: 8, alignItems:'center' }}>
                <input className="input" value={row.key} placeholder="nama" onChange={(e)=>setEnvRows((p:EnvRow[])=>p.map(x=>x.id===row.id?{...x,key:e.target.value}:x))} />
                <input className="input" value={row.value} placeholder="nilai" onChange={(e)=>setEnvRows((p:EnvRow[])=>p.map(x=>x.id===row.id?{...x,value:e.target.value}:x))} />
                <button className="btn-ghost" style={{ padding:'8px 10px', color:'var(--bad)' }} onClick={()=>setEnvRows((p:EnvRow[])=>p.filter(x=>x.id!==row.id))}><Trash2 size={14}/></button>
              </div>
            ))}
            <InfoNote>Variabel disimpan lokal di perangkat. Cocok untuk base URL, API key, atau token yang sering dipakai ulang.</InfoNote>
          </div>
        </SectionCard>
      )}

      {tool === 'url' && (
        <SectionCard title="URL Parser" icon={<Link2 size={16} color="var(--accent)" />}>
          <div style={{ display:'grid', gap:10 }}>
            <input className="input" value={urlIn} onChange={e=>setUrlIn(e.target.value)} placeholder="https://..." />
            <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
              <button className="btn-primary" onClick={doUrl}>Parse URL</button>
              <button className="btn-ghost" onClick={()=>{ try { const u=new URL(urlIn); setUrlIn(u.origin + u.pathname); } catch(e:any){ showAlert(String(e?.message||e),{title:'URL'});} }}>Strip Query</button>
              <button className="btn-ghost" onClick={()=>copyText(urlOut)}><Copy size={14}/> Copy</button>
            </div>
            <textarea className="input" readOnly style={{ minHeight: 180, fontFamily:'ui-monospace,monospace' }} value={urlOut} />
          </div>
        </SectionCard>
      )}

      {tool === 'encode' && (
        <SectionCard title="Encode / Decode" icon={<Binary size={16} color="var(--accent)" />}>
          <div style={{ display:'grid', gap: 10 }}>
            <textarea className="input" style={{ minHeight: 120, fontFamily:'ui-monospace,monospace' }} value={encIn} onChange={e=>setEncIn(e.target.value)} placeholder="Input..." />
            <div style={{ display:'flex', gap: 8, flexWrap:'wrap' }}>
              <button className="btn-ghost" onClick={()=>setEncOut(b64Encode(encIn))}>Base64 Encode</button>
              <button className="btn-ghost" onClick={()=>setEncOut(b64Decode(encIn))}>Base64 Decode</button>
              <button className="btn-ghost" onClick={()=>setEncOut(urlEncode(encIn))}>URL Encode</button>
              <button className="btn-ghost" onClick={()=>setEncOut(urlDecode(encIn))}>URL Decode</button>
              <button className="btn-ghost" onClick={()=>setEncOut(toHex(encIn))}>To Hex</button>
              <button className="btn-ghost" onClick={()=>setEncOut(fromHex(encIn))}>From Hex</button>
            </div>
            <textarea className="input" readOnly style={{ minHeight: 120, fontFamily:'ui-monospace,monospace' }} value={encOut} placeholder="Output..." />
            <div><button className="btn-ghost" onClick={()=>copyText(encOut)} style={{ padding:'8px 10px', display:'inline-flex', alignItems:'center', gap: 6 }}><Copy size={14}/> Copy Output</button></div>
          </div>
        </SectionCard>
      )}

      {tool === 'hash' && (
        <SectionCard title="Hash" icon={<Hash size={16} color="var(--accent)" />}>
          <div style={{ display:'grid', gap: 10 }}>
            <textarea className="input" style={{ minHeight: 100, fontFamily:'ui-monospace,monospace' }} value={hashIn} onChange={e=>setHashIn(e.target.value)} placeholder="Text to hash..." />
            <div style={{ display:'flex', gap: 8, flexWrap:'wrap', alignItems:'center' }}>
              <div style={{ width: 180 }}><CustomSelect value={hashAlgo} onChange={v=>setHashAlgo(v as any)} options={['SHA-1','SHA-256','SHA-384','SHA-512'].map(x=>({value:x,label:x}))} /></div>
              <button className="btn-primary" onClick={doHash}>Generate Hash</button>
              <button className="btn-ghost" onClick={()=>copyText(hashOut)}><Copy size={14}/> Copy</button>
              <button className="btn-ghost" onClick={()=>setHashOut(uuidv4())}><Wand2 size={14}/> UUID v4</button>
            </div>
            <input className="input" readOnly value={hashOut} style={{ fontFamily:'ui-monospace,monospace' }} placeholder="Hash output..." />
          </div>
        </SectionCard>
      )}

      {tool === 'jwt' && (
        <SectionCard title="JWT Decode" icon={<Braces size={16} color="var(--accent)" />}>
          <div style={{ display:'grid', gap: 10 }}>
            <textarea className="input" style={{ minHeight: 100, fontFamily:'ui-monospace,monospace' }} value={jwtIn} onChange={e=>setJwtIn(e.target.value)} placeholder="Paste JWT token..." />
            <div style={{ display:'flex', gap: 8, flexWrap:'wrap' }}>
              <button className="btn-primary" onClick={doJwt}>Decode JWT</button>
              <button className="btn-ghost" onClick={()=>copyText(jwtOut)}><Copy size={14}/> Copy</button>
            </div>
            <textarea className="input" readOnly style={{ minHeight: 180, fontFamily:'ui-monospace,monospace' }} value={jwtOut} placeholder="Decoded header/payload..." />
            <InfoNote>Decode lokal (tanpa kirim token ke server). Signature tidak diverifikasi.</InfoNote>
          </div>
        </SectionCard>
      )}

      {tool === 'timestamp' && (
        <SectionCard title="Timestamp Converter" icon={<Clock size={16} color="var(--accent)" />}>
          <div style={{ display:'grid', gap: 10 }}>
            <div style={{ display:'flex', gap: 8, flexWrap:'wrap' }}>
              <input className="input" style={{ flex:'1 1 220px' }} value={tsIn} onChange={e=>setTsIn(e.target.value)} placeholder="Unix seconds/ms..." />
              <button className="btn-ghost" onClick={()=>setTsIn(String(Math.floor(Date.now()/1000)))}><RefreshCw size={14}/> Now</button>
              <button className="btn-primary" onClick={doTs}>Convert</button>
            </div>
            <textarea className="input" readOnly style={{ minHeight: 120, fontFamily:'ui-monospace,monospace' }} value={tsOut} placeholder="Hasil konversi..." />
          </div>
        </SectionCard>
      )}

      {tool === 'json' && (
        <SectionCard title="JSON Formatter / Validator" icon={<Braces size={16} color="var(--accent)" />}>
          <div style={{ display:'grid', gap: 10 }}>
            <textarea className="input" style={{ minHeight: 160, fontFamily:'ui-monospace,monospace' }} value={jsonIn} onChange={e=>setJsonIn(e.target.value)} />
            <div style={{ display:'flex', gap: 8, flexWrap:'wrap' }}>
              <button className="btn-primary" onClick={doJson}>Format / Validate</button>
              <button className="btn-ghost" onClick={()=>{ try { setJsonIn(JSON.stringify(JSON.parse(jsonIn))); } catch(e:any){ showAlert('JSON tidak valid: '+(e?.message||e),{title:'JSON'}); } }}>Minify</button>
              <button className="btn-ghost" onClick={()=>copyText(jsonOut)}><Copy size={14}/> Copy</button>
            </div>
            <textarea className="input" readOnly style={{ minHeight: 180, fontFamily:'ui-monospace,monospace' }} value={jsonOut} />
          </div>
        </SectionCard>
      )}

      {tool === 'regex' && (
        <SectionCard title="Regex Tester" icon={<Search size={16} color="var(--accent)" />}>
          <div style={{ display:'grid', gap: 10 }}>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 120px auto', gap: 8 }}>
              <input className="input" value={regexPattern} onChange={e=>setRegexPattern(e.target.value)} placeholder="Pattern" />
              <input className="input" value={regexFlags} onChange={e=>setRegexFlags(e.target.value)} placeholder="Flags (gim)" />
              <button className="btn-primary" onClick={doRegex}>Test</button>
            </div>
            <textarea className="input" style={{ minHeight: 110, fontFamily:'ui-monospace,monospace' }} value={regexText} onChange={e=>setRegexText(e.target.value)} placeholder="Text..." />
            <textarea className="input" readOnly style={{ minHeight: 140, fontFamily:'ui-monospace,monospace' }} value={regexOut} placeholder="Matches..." />
          </div>
        </SectionCard>
      )}

      {tool === 'diff' && (
        <SectionCard title="Text Diff (line)" icon={<ArrowLeftRight size={16} color="var(--accent)" />}>
          <div style={{ display:'grid', gap: 10 }}>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(min(100%,260px),1fr))', gap: 10 }}>
              <textarea className="input" style={{ minHeight: 160, fontFamily:'ui-monospace,monospace' }} value={diffA} onChange={e=>setDiffA(e.target.value)} placeholder="Text A" />
              <textarea className="input" style={{ minHeight: 160, fontFamily:'ui-monospace,monospace' }} value={diffB} onChange={e=>setDiffB(e.target.value)} placeholder="Text B" />
            </div>
            <div className="card-soft" style={{ padding: 10, maxHeight: 260, overflow:'auto', fontFamily:'ui-monospace,monospace', fontSize: 12, lineHeight: 1.7 }}>
              {diffRows.map((r,i)=>(<div key={i} style={{ whiteSpace:'pre-wrap', color: r.t==='add' ? 'var(--good)' : r.t==='del' ? 'var(--bad)' : 'var(--muted)' }}>{r.t==='add'?'+ ':r.t==='del'?'- ':'  '}{r.l}</div>))}
            </div>
          </div>
        </SectionCard>
      )}

      {tool === 'ws' && (
        <SectionCard title="WebSocket Tester" icon={<Link2 size={16} color="var(--accent)" />} right={<Chip tone={wsConnected ? 'var(--good)' : 'var(--muted)'}>{wsConnected ? 'Connected' : 'Disconnected'}</Chip>}>
          <div style={{ display:'grid', gap: 10 }}>
            <input className="input" value={wsUrl} onChange={e=>setWsUrl(e.target.value)} placeholder="wss://..." />
            <div style={{ display:'flex', gap: 8, flexWrap:'wrap' }}>
              <button className="btn-primary" onClick={wsConnect}>Connect</button>
              <button className="btn-ghost" onClick={wsDisconnect}>Disconnect</button>
              <button className="btn-ghost" onClick={()=>setWsLog([])}>Clear Log</button>
            </div>
            <textarea className="input" style={{ minHeight: 80, fontFamily:'ui-monospace,monospace' }} value={wsMsg} onChange={e=>setWsMsg(e.target.value)} placeholder="Message..." />
            <button className="btn-ghost" onClick={wsSend} style={{ width:'fit-content' }}>Send Message</button>
            <div className="card-soft" style={{ padding: 10, maxHeight: 240, overflow:'auto', fontFamily:'ui-monospace,monospace', fontSize: 12, lineHeight: 1.7 }}>
              {wsLog.length === 0 ? <div style={{ color:'var(--muted)' }}>Belum ada log.</div> : wsLog.map((l,i)=><div key={i} style={{ whiteSpace:'pre-wrap', color:'var(--text)' }}>{l}</div>)}
            </div>
          </div>
        </SectionCard>
      )}

      {tool === 'net' && (
        <SectionCard title="Network Check (DNS/HTTPS)" icon={<Globe2 size={16} color="var(--accent)" />} right={<Chip tone={netBusy ? 'var(--warn)' : 'var(--muted)'}>{netBusy ? 'Checking...' : 'Ready'}</Chip>}>
          <div style={{ display:'grid', gap: 10 }}>
            <div style={{ display:'flex', gap: 8, flexWrap:'wrap' }}>
              <input className="input" style={{ flex:'1 1 220px' }} value={netDomain} onChange={e=>setNetDomain(e.target.value)} placeholder="domain.com" />
              <button className="btn-primary" onClick={runNetCheck} disabled={netBusy}>{netBusy ? 'Checking...' : 'Check'}</button>
              <button className="btn-ghost" onClick={()=>copyText(netOut)}>Copy</button>
            </div>
            <textarea className="input" readOnly style={{ minHeight: 220, fontFamily:'ui-monospace,monospace' }} value={netOut} placeholder="Hasil DNS/HTTPS check..." />
            <InfoNote>Cek DNS (Google DoH + Cloudflare DoH) dan HTTPS HEAD timing. Berguna untuk troubleshooting jaringan/proxy.</InfoNote>
          </div>
        </SectionCard>
      )}
    </div>
  );
}
