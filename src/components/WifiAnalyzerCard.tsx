import CustomSelect from './CustomSelect';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Download, Eye, Radar, RefreshCw, RotateCcw, Search, Share2, Trash2, Upload, Wifi, WifiOff } from 'lucide-react';
import { SectionCard, EmptyState, Chip, Metric, InfoNote } from './ui';
import type { WifiNetwork } from '../types';
import { getWifiScan, hasPermission, requestLocationPermission, shareText } from '../lib/bridge';
import { dbmLevel } from '../lib/format';
import { showAlert } from '../lib/uiDialog';
import { ouiDbSize } from '../lib/oui';
import WifiChannelChart from './WifiChannelChart';
import {
  bandLabel,
  bestChannelPerBand,
  channelFor,
  channelMeta,
  channelOverlap,
  channelPlan,
  channelWidth,
  computeChannelRatings as computeChannelRatingsLocal,
  fmtDistance,
  freqBand,
  securityAudit,
  signalScore,
  toApInput,
  vendorFromBssid,
  type ChannelRating,
} from '../lib/wifiAnalysis';
import { analyzeChannels } from '../lib/wifiEngine';
import {
  WIFI_SNAPSHOT_KEY,
  buildSnapshotExport,
  compareNetworks,
  createSnapshot,
  normalizeSnapshots,
  parseSnapshotBundle,
  type WifiSnapshot,
} from '../lib/wifiSnapshots';

type ViewId = 'ap' | 'graph' | 'rating' | 'time' | 'vendor' | 'compare' | 'snap';
type SortKey = 'signal' | 'ssid' | 'channel' | 'security';
type BandKey = 'all' | '2.4' | '5' | '6';

type WifiRow = WifiNetwork & { _band: ReturnType<typeof freqBand>; _score: number; _sec: ReturnType<typeof securityAudit>; _dist: string; _vendor: string; _ch: number };

function readStoredSnapshots(): WifiSnapshot[] {
  try {
    return normalizeSnapshots(JSON.parse(localStorage.getItem(WIFI_SNAPSHOT_KEY) || '[]'));
  } catch {
    return [];
  }
}

function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

function pickJsonFile(onFile: (file: File) => void | Promise<void>, title = 'Import') {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = 'application/json,.json';
  inp.onchange = () => {
    const f = inp.files?.[0];
    if (!f) return;
    Promise.resolve(onFile(f)).catch((e: any) => showAlert(String(e?.message || e), { title }));
  };
  inp.click();
}

export default function WifiAnalyzerCard() {
  const [networks, setNetworks] = useState<WifiNetwork[]>([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [band, setBand] = useState<BandKey>('all');
  const [sortBy, setSortBy] = useState<SortKey>('signal');
  const [view, setView] = useState<ViewId>('ap');
  const [onlySecure, setOnlySecure] = useState(false);
  const [minRssi, setMinRssi] = useState(-100);
  const [showHidden, setShowHidden] = useState(true);
  const [compactView, setCompactView] = useState(false);
  const [autoScan, setAutoScan] = useState(true);
  const [intervalSec, setIntervalSec] = useState(10);
  const [selected, setSelected] = useState<string>('');
  const [history, setHistory] = useState<Record<string, { t: number; rssi: number }[]>>({});
  const [snapshots, setSnapshots] = useState<WifiSnapshot[]>(() => readStoredSnapshots());
  const [snapLabel, setSnapLabel] = useState('');
  const [openSnapId, setOpenSnapId] = useState('');
  const [viewingSnapshotId, setViewingSnapshotId] = useState('');
  const [liveNetworks, setLiveNetworks] = useState<WifiNetwork[]>([]);
  const lastScanRef = useRef<number>(0);
  const [nativeRatings, setNativeRatings] = useState<{ sig: string; list: ChannelRating[]; native: boolean } | null>(null);
  const [cmpA, setCmpA] = useState('');
  const [cmpB, setCmpB] = useState('');

  const refresh = async () => {
    setLoading(true);
    try {
      const data = await getWifiScan();
      const arr = Array.isArray(data) ? data : [];
      setNetworks(arr);
      setLiveNetworks(arr);
      setViewingSnapshotId('');
      const t = Date.now();
      lastScanRef.current = t;
      setHistory(prev => {
        const next = { ...prev };
        for (const n of arr) {
          const key = n.bssid || `${n.ssid}|${n.frequency}`;
          const list = (next[key] || []).slice(-29);
          list.push({ t, rssi: n.rssi ?? -127 });
          next[key] = list;
        }
        // prune old keys not seen recently
        const seen = new Set(arr.map(n => n.bssid || `${n.ssid}|${n.frequency}`));
        for (const k of Object.keys(next)) {
          if (!seen.has(k) && next[k].length && (t - next[k][next[k].length-1].t) > 120000) delete next[k];
        }
        return next;
      });
    } finally { setLoading(false); }
  };

  useEffect(() => {
    try { localStorage.setItem(WIFI_SNAPSHOT_KEY, JSON.stringify(snapshots)); } catch { /* storage full/unavailable */ }
  }, [snapshots]);

  useEffect(() => { refresh().catch(() => {}); }, []);
  useEffect(() => {
    if (!autoScan) return;
    const ms = Math.max(3, intervalSec) * 1000;
    const t = setInterval(() => { refresh().catch(() => {}); }, ms);
    return () => clearInterval(t);
  }, [autoScan, intervalSec]);

  const rows: WifiRow[] = useMemo(() => {
    return (networks || []).map(n => {
      const _band = freqBand(n.frequency);
      return {
        ...n,
        channel: n.channel || channelFor(n.frequency),
        _band,
        _score: signalScore(n.rssi ?? -127),
        _sec: securityAudit(n.security),
        _dist: fmtDistance(n.rssi ?? -127, n.frequency),
        _vendor: vendorFromBssid(n.bssid),
        _ch: n.channel || channelFor(n.frequency),
      };
    });
  }, [networks]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = rows.filter((n) => {
      if (!showHidden && !(n.ssid || '').trim()) return false;
      if (band !== 'all' && n._band !== band) return false;
      if ((n.rssi ?? -127) < minRssi) return false;
      if (onlySecure && (n._sec.score <= 1)) return false;
      if (q) {
        const hay = `${n.ssid} ${n.bssid} ${n.security} ${n._vendor} ${n._ch}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    list.sort((a,b) => {
      if (sortBy === 'signal') return (b.rssi - a.rssi) || a.ssid.localeCompare(b.ssid);
      if (sortBy === 'ssid') return (a.ssid || '~').localeCompare(b.ssid || '~');
      if (sortBy === 'channel') return (a._ch - b._ch) || (b.rssi - a.rssi);
      if (sortBy === 'security') return (b._sec.score - a._sec.score) || (b.rssi - a.rssi);
      return 0;
    });
    return list;
  }, [rows, query, band, minRssi, onlySecure, sortBy, showHidden]);

  const selectedNet = useMemo(() => filtered.find(n => (n.bssid || n.ssid) === selected) || filtered[0] || null, [filtered, selected]);
  useEffect(() => { if (!selected && filtered[0]) setSelected(filtered[0].bssid || filtered[0].ssid); }, [filtered, selected]);

  const summary = useMemo(() => {
    const all = filtered;
    const best = [...all].sort((a,b)=>b.rssi-a.rssi)[0];
    const chCount: Record<number, number> = {};
    for (const n of all) { if (n._ch > 0) chCount[n._ch] = (chCount[n._ch] || 0) + 1; }
    const crowded = Object.entries(chCount).sort((a,b)=>Number(b[1])-Number(a[1]))[0];
    return {
      total: all.length,
      strong: all.filter(n => n.rssi >= -60).length,
      open: all.filter(n => n._sec.score === 0).length,
      bestName: best?.ssid || '-',
      bestRssi: best?.rssi ?? null,
      crowded: crowded ? `CH ${crowded[0]} (${crowded[1]} AP)` : '-',
    };
  }, [filtered]);

  const apInputs = useMemo(() => rows.map(toApInput), [rows]);
  const inputsSig = useMemo(
    () => apInputs.map((a) => `${a.bssid}:${a.rssi}:${a.channel}`).join('|'),
    [apInputs],
  );

  useEffect(() => {
    if (apInputs.length === 0) return;
    let cancelled = false;
    const sig = inputsSig;
    analyzeChannels(apInputs)
      .then((res) => { if (!cancelled) setNativeRatings({ sig, list: res.ratings, native: res.native }); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [inputsSig]);

  const ratings = useMemo<ChannelRating[]>(() => {
    if (nativeRatings && nativeRatings.sig === inputsSig) return nativeRatings.list;
    return computeChannelRatingsLocal(apInputs);
  }, [nativeRatings, inputsSig, apInputs]);

  const recommendations = useMemo(() => bestChannelPerBand(ratings), [ratings]);

  const overlap = useMemo(() => channelOverlap(apInputs, '2.4'), [apInputs]);

  const saveSnapshot = () => {
    if (!filtered.length) { showAlert('Tidak ada AP untuk disimpan. Lakukan scan terlebih dahulu.', { title: 'Snapshot' }); return; }
    const snap = createSnapshot(filtered, snapLabel);
    setSnapshots((prev) => [snap, ...prev].slice(0, 30));
    setSnapLabel('');
  };

  const restoreSnapshot = (snap: WifiSnapshot) => {
    if (!snap.networks.length) { showAlert('Snapshot ini hanya berisi metadata (format lama) tanpa daftar AP lengkap.', { title: 'Snapshot Legacy' }); return; }
    setNetworks(snap.networks);
    setAutoScan(false);
    setViewingSnapshotId(snap.id);
  };

  const backToLive = () => {
    setViewingSnapshotId('');
    setAutoScan(true);
    refresh().catch(() => {});
  };

  const deleteSnapshot = (id: string) => {
    setSnapshots((prev) => prev.filter((s) => s.id !== id));
    if (openSnapId === id) setOpenSnapId('');
    if (viewingSnapshotId === id) setViewingSnapshotId('');
  };

  const exportSnapshots = (list: WifiSnapshot[] = snapshots) => {
    if (!list.length) { showAlert('Belum ada snapshot untuk diekspor.', { title: 'Snapshot' }); return; }
    downloadJson(`mandala-wifi-snapshots-${Date.now()}.json`, buildSnapshotExport(list));
  };

  const importSnapshotsFile = async (file: File) => {
    const incoming = parseSnapshotBundle(await file.text());
    setSnapshots((prev) => {
      const byId = new Map<string, WifiSnapshot>();
      for (const s of [...incoming, ...prev]) byId.set(s.id, s);
      return Array.from(byId.values()).sort((a, b) => b.ts - a.ts).slice(0, 30);
    });
    showAlert(`${incoming.length} snapshot diimpor.`, { title: 'Import Snapshot' });
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), networks: filtered }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `mandala-wifi-scan-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const exportCsv = () => {
    const header = ['SSID','BSSID','Vendor','RSSI(dBm)','Quality(%)','Band','Channel','Frequency(MHz)','Security','DistanceEst','Bandwidth'];
    const lines = filtered.map(n => [n.ssid, n.bssid, n._vendor, n.rssi, n._score, bandLabel(n.frequency), n._ch, n.frequency, n.security, n._dist, n.bandwidth || channelWidth(n.frequency)]
      .map(v => `"${String(v ?? '').replace(/"/g,'""')}"`).join(','));
    const blob = new Blob([header.join(',') + '\n' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `mandala-wifi-scan-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const copySelected = async () => {
    if (!selectedNet) return;
    const text = [
      `SSID: ${selectedNet.ssid || '(hidden)'}`,
      `BSSID: ${selectedNet.bssid}`,
      `Vendor: ${selectedNet._vendor || '-'}`,
      `RSSI: ${selectedNet.rssi} dBm (${selectedNet._score}%)`,
      `Band: ${bandLabel(selectedNet.frequency)}`,
      `Channel: ${selectedNet._ch || '-'}`,
      `Frequency: ${selectedNet.frequency} MHz`,
      `Security: ${selectedNet.security}`,
      `Bandwidth: ${selectedNet.bandwidth || channelWidth(selectedNet.frequency)}`,
      `Distance (estimasi): ${selectedNet._dist}`,
      `Scan: ${new Date(lastScanRef.current || Date.now()).toLocaleString()}`,
    ].join('\n');
    await shareText(text);
    try { await navigator.clipboard?.writeText(text); } catch {}
  };

  const timeSeriesKeys = useMemo(() => {
    // top 5 strongest in current filter
    return [...filtered].sort((a,b)=>b.rssi-a.rssi).slice(0,5).map(n => n.bssid || `${n.ssid}|${n.frequency}`);
  }, [filtered]);

  const timeGraph = useMemo(() => {
    const keys = timeSeriesKeys;
    const labels = keys.map(k => {
      const n = rows.find(x => (x.bssid || `${x.ssid}|${x.frequency}`) === k);
      return n ? (n.ssid || n.bssid) : k;
    });
    const series = keys.map(k => (history[k] || []).map(p => p.rssi));
    const maxLen = Math.max(2, ...series.map(s => s.length));
    return { keys, labels, series, maxLen };
  }, [timeSeriesKeys, history, rows]);

  const permOk = hasPermission('android.permission.ACCESS_FINE_LOCATION');

  return (
    <SectionCard
      title="Wi-Fi Analyzer"
      icon={<Radar size={18} color="var(--accent)" />}
      right={
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <Chip tone="var(--accent)">{filtered.length} AP</Chip>
          <button className="btn-ghost" onClick={refresh} disabled={loading} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 10px' }}>
            <RefreshCw size={14} className={loading ? 'spin' : ''} /> {loading ? 'Scanning...' : 'Scan'}
          </button>
        </div>
      }
    >
      <div style={{ display: 'grid', gap: 12 }}>
        {!permOk && (
          <div style={{ display:'flex', gap:10, alignItems:'center', justifyContent:'space-between', padding: 12, borderRadius: 12, border:'1px solid color-mix(in srgb, var(--warn) 35%, transparent)', background:'color-mix(in srgb, var(--warn) 8%, transparent)', flexWrap:'wrap' }}>
            <div style={{ fontSize: 12.5, color:'var(--text)', lineHeight: 1.6 }}>
              Izin lokasi diperlukan agar Android menampilkan SSID/BSSID hasil scan Wi‑Fi secara lengkap.
            </div>
            <button className="btn-ghost" onClick={() => requestLocationPermission()} style={{ padding:'8px 10px' }}>Minta Izin Lokasi</button>
          </div>
        )}

        <div className="card-soft" style={{ padding: 10 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {([
              ['ap','Access Points'],
              ['graph','Channel Graph'],
              ['rating','Channel Rating'],
              ['time','Time Graph'],
              ['vendor','Vendor/OUI'],
              ['compare','Compare AP'],
              ['snap','Snapshot'],
            ] as [ViewId,string][]).map(([id,label]) => (
              <button key={id} className={`pill-tab ${view===id?'active':''}`} onClick={() => setView(id)}>{label}</button>
            ))}
          </div>
        </div>

        <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
          <label style={{ display: 'grid', gap: 6 }}>
            <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700 }}>Cari (SSID/BSSID/Vendor/CH)</span>
            <div style={{ position: 'relative' }}>
              <Search size={14} style={{ position: 'absolute', left: 10, top: 11, color: 'var(--muted)' }} />
              <input className="input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Contoh: Mandala / TP-Link / 241..." style={{ paddingLeft: 30 }} />
            </div>
          </label>
          <label style={{ display: 'grid', gap: 6 }}>
            <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700 }}>Band</span>
            <CustomSelect value={band} onChange={(v) => setBand(v as BandKey)} options={[
              { value: 'all', label: 'Semua Band' },
              { value: '2.4', label: '2.4 GHz' },
              { value: '5', label: '5 GHz' },
              { value: '6', label: '6 GHz' },
            ]} />
          </label>
          <label style={{ display: 'grid', gap: 6 }}>
            <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700 }}>Sort</span>
            <CustomSelect value={sortBy} onChange={(v) => setSortBy(v as SortKey)} options={[
              { value: 'signal', label: 'Sinyal Terkuat' },
              { value: 'ssid', label: 'Nama (SSID)' },
              { value: 'channel', label: 'Channel' },
              { value: 'security', label: 'Keamanan' },
            ]} />
          </label>
          <label style={{ display: 'grid', gap: 6 }}>
            <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700 }}>Min RSSI ({minRssi} dBm)</span>
            <input type="range" min={-100} max={-30} step={1} value={minRssi} onChange={(e) => setMinRssi(Number(e.target.value))} />
          </label>
        </div>

        <div style={{ display:'flex', gap: 8, flexWrap:'wrap', alignItems:'center' }}>
          <button className={`chip ${autoScan ? 'active' : ''}`} style={{ cursor:'pointer', color: autoScan ? 'var(--accent)' : 'var(--muted)' }} onClick={() => setAutoScan(v=>!v)}>{autoScan ? '✓ ' : ''}Auto Scan</button>
          <label style={{ display:'inline-flex', alignItems:'center', gap: 8, fontSize: 12, color:'var(--muted)' }}>
            Interval
            <select className="input" style={{ width: 90, padding:'6px 8px' }} value={intervalSec} onChange={(e)=>setIntervalSec(Number(e.target.value))}>
              {[3,5,10,15,30,60].map(s => <option key={s} value={s}>{s}s</option>)}
            </select>
          </label>
          <button className={`chip`} style={{ cursor:'pointer', color: onlySecure ? 'var(--good)' : 'var(--muted)' }} onClick={() => setOnlySecure(v=>!v)}>{onlySecure ? '✓ ' : ''}Sembunyikan Open/WEP</button>
          <button className={`chip`} style={{ cursor:'pointer', color: !showHidden ? 'var(--accent)' : 'var(--muted)' }} onClick={() => setShowHidden(v=>!v)}>{!showHidden ? '✓ ' : ''}Sembunyikan SSID Hidden</button>
          <button className={`chip`} style={{ cursor:'pointer', color: compactView ? 'var(--accent)' : 'var(--muted)' }} onClick={() => setCompactView(v=>!v)}>{compactView ? '✓ ' : ''}Tampilan Ringkas</button>
          <button className="btn-ghost" onClick={exportCsv} style={{ padding:'7px 10px', display:'inline-flex', gap:6, alignItems:'center' }}><Download size={14}/> CSV</button>
          <button className="btn-ghost" onClick={exportJson} style={{ padding:'7px 10px', display:'inline-flex', gap:6, alignItems:'center' }}><Download size={14}/> JSON</button>
          <button className="btn-ghost" onClick={copySelected} style={{ padding:'7px 10px', display:'inline-flex', gap:6, alignItems:'center' }}><Copy size={14}/> Copy Detail</button>
          <button className="btn-ghost" onClick={async ()=>{ const text = filtered.map(n=>`${n.ssid||'(hidden)'}\t${n.bssid}\t${n.rssi}dBm\tCH${n._ch}\t${bandLabel(n.frequency)}\t${n.security}`).join('\n'); try{ await navigator.clipboard?.writeText(text); }catch{} await shareText(text); }} style={{ padding:'7px 10px', display:'inline-flex', gap:6, alignItems:'center' }}><Copy size={14}/> Copy Semua</button>
          <button className="btn-ghost" onClick={saveSnapshot} style={{ padding:'7px 10px', display:'inline-flex', gap:6, alignItems:'center' }}>Simpan Snapshot</button>
        </div>

        {viewingSnapshotId && (() => {
          const snap = snapshots.find((x) => x.id === viewingSnapshotId);
          return (
            <div className="card-soft" style={{ padding: 10, display:'flex', justifyContent:'space-between', alignItems:'center', gap: 10, flexWrap:'wrap', border:'1px solid color-mix(in srgb, var(--accent) 35%, transparent)' }}>
              <div style={{ fontSize: 12, color:'var(--text)' }}>
                Menampilkan <b>snapshot</b>{snap ? `: ${snap.label}` : ''} ({networks.length} AP) — data live dijeda.
              </div>
              <button className="btn-ghost" onClick={backToLive} style={{ padding:'6px 10px', display:'inline-flex', gap:6, alignItems:'center' }}>
                <RotateCcw size={13} /> Kembali ke Live
              </button>
            </div>
          );
        })()}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 10 }}>
          <Metric label="Terkuat" value={summary.bestRssi == null ? summary.bestName : `${summary.bestName}`} sub={summary.bestRssi == null ? '-' : `${summary.bestRssi} dBm`} />
          <Metric label="Kualitas Sinyal Bagus" value={String(summary.strong)} sub={`dari ${summary.total} AP`} tone="var(--good)" />
          <Metric label="Jaringan Terbuka" value={String(summary.open)} sub={summary.open > 0 ? 'Perlu perhatian' : 'Aman'} tone={summary.open > 0 ? 'var(--warn)' : 'var(--good)'} />
          <Metric label="Channel Paling Padat" value={summary.crowded} sub="indikasi interferensi" />
        </div>

        {(view === 'graph' || view === 'ap') && <WifiChannelChart networks={filtered as any} />}

        {view === 'rating' && (
          <div className="card-soft" style={{ padding: 12, display:'grid', gap: 10 }}>
            <div style={{ display:'flex', justifyContent:'space-between', gap:8, alignItems:'center', flexWrap:'wrap' }}>
              <div style={{ fontSize: 13, fontWeight: 800, color:'var(--text)' }}>Channel Rating (Rekomendasi)</div>
              <Chip tone={nativeRatings?.sig === inputsSig && nativeRatings.native ? 'var(--good)' : 'var(--muted)'}>
                {nativeRatings?.sig === inputsSig && nativeRatings.native ? 'Engine: Rust native' : 'Engine: lokal'}
              </Chip>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))', gap: 10 }}>
              {(['2.4','5','6'] as const).map(b => {
                const rec = recommendations[b];
                return (
                  <div key={b} style={{ padding: 12, borderRadius: 12, border:'1px solid var(--border-subtle)', background:'rgba(255,255,255,0.02)' }}>
                    <div style={{ display:'flex', justifyContent:'space-between', gap:6, alignItems:'center' }}>
                      <span style={{ fontSize: 11, color:'var(--muted)', fontWeight: 700 }}>{b} GHz</span>
                      <Chip tone={rec && rec.score>=70 ? 'var(--good)' : rec && rec.score>=40 ? 'var(--warn)' : 'var(--bad)'}>{rec ? `Skor ${rec.score}` : '-'}</Chip>
                    </div>
                    <div style={{ marginTop: 6, fontSize: 18, fontWeight: 900, color:'var(--text)' }}>{rec ? `CH ${rec.channel}` : '-'}</div>
                    <div style={{ marginTop: 4, fontSize: 11, color:'var(--muted)' }}>{rec ? `${rec.aps} AP • max ${rec.maxRssi} dBm` : 'Tidak ada data'}</div>
                  </div>
                );
              })}
            </div>
            {(() => {
              const plan = channelPlan(ratings);
              if (!plan.length) return null;
              return (
                <div className="card-soft" style={{ padding: 10, display:'grid', gap: 8 }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color:'var(--text)' }}>Rencana Channel & Lebar Kanal</div>
                  <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(min(100%,180px),1fr))', gap: 8 }}>
                    {plan.map((p) => (
                      <div key={p.band} style={{ padding: 10, borderRadius: 10, border:'1px solid var(--border-subtle)', background:'rgba(255,255,255,0.02)' }}>
                        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap: 6, flexWrap:'wrap' }}>
                          <span style={{ fontSize: 11, fontWeight: 800, color:'var(--muted)' }}>{p.band} GHz</span>
                          <span style={{ display:'inline-flex', gap: 4, flexWrap:'wrap' }}>
                            <span className="chip" style={{ color:'var(--accent)' }}>CH {p.channel}</span>
                            <span className="chip">{p.width}</span>
                            {p.dfs && <span className="chip" style={{ color:'var(--warn)' }}>DFS</span>}
                          </span>
                        </div>
                        <div style={{ marginTop: 6, fontSize: 11, color:'var(--muted)', lineHeight: 1.5 }}>{p.note}</div>
                        {p.alternatives.length > 0 && <div style={{ marginTop: 4, fontSize: 10.5, color:'var(--muted2)' }}>Alternatif: CH {p.alternatives.join(', ')}</div>}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}
            <div className="card-soft" style={{ padding: 10, display:'grid', gap: 8 }}>
              <div style={{ fontSize: 12, fontWeight: 800, color:'var(--text)' }}>Interferensi 2.4 GHz (Overlap)</div>
              <div style={{ display:'flex', gap: 4, alignItems:'flex-end', height: 84 }}>
                {overlap.filter(o => o.channel <= 13).map((o) => {
                  const maxI = Math.max(1, ...overlap.map(x => x.interference));
                  const h = Math.max(2, Math.round((o.interference / maxI) * 64));
                  return (
                    <div key={o.channel} title={`CH ${o.channel}: interferensi ${o.interference} • ${o.aps} AP`} style={{ flex: 1, display:'flex', flexDirection:'column', alignItems:'center', gap: 4 }}>
                      <div style={{ width:'100%', height: h, borderRadius: 4, background: o.interference === 0 ? 'var(--good)' : o.interference >= maxI * 0.66 ? 'var(--bad)' : 'var(--warn)', opacity: 0.85 }} />
                      <span style={{ fontSize: 9, color:'var(--muted)' }}>{o.channel}</span>
                    </div>
                  );
                })}
              </div>
              <div style={{ fontSize: 11, color:'var(--muted)' }}>Channel dengan batang rendah lebih bebas interferensi. Rekomendasi 2.4 GHz: <b style={{ color:'var(--text)' }}>{recommendations['2.4'] ? `CH ${recommendations['2.4'].channel}` : '-'}</b></div>
            </div>
            <div style={{ overflowX:'auto' }}>
              <table style={{ width:'100%', borderCollapse:'collapse', fontSize:12 }}>
                <thead><tr style={{ color:'var(--muted)', textAlign:'left' }}>
                  <th style={{ padding:'8px 6px' }}>Band</th><th style={{ padding:'8px 6px' }}>Channel</th><th style={{ padding:'8px 6px' }}>AP</th><th style={{ padding:'8px 6px' }}>Max RSSI</th><th style={{ padding:'8px 6px' }}>Info</th><th style={{ padding:'8px 6px' }}>Skor</th>
                </tr></thead>
                <tbody>
                  {ratings.slice(0,40).map((r, i) => (
                      <tr key={`${r.band}-${r.channel}-${i}`} style={{ borderTop:'1px solid var(--border-subtle)' }}>
                        <td style={{ padding:'8px 6px' }}>{r.band} GHz</td>
                        <td style={{ padding:'8px 6px', fontWeight:700 }}>{r.channel}</td>
                        <td style={{ padding:'8px 6px' }}>{r.aps}</td>
                        <td style={{ padding:'8px 6px' }}>{r.maxRssi} dBm</td>
                        <td style={{ padding:'8px 6px', fontSize: 11, color:'var(--muted)' }}>{(() => { const m = channelMeta(r.channel, r.band); return [m.unii, m.dfs ? 'DFS' : '', m.nonOverlapping ? 'Non-overlap' : ''].filter(Boolean).join(' • ') || '-'; })()}</td>
                        <td style={{ padding:'8px 6px', color: r.score>=70?'var(--good)':r.score>=40?'var(--warn)':'var(--bad)', fontWeight:800 }}>{r.score}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {view === 'time' && (
          <div className="card-soft" style={{ padding: 12, display:'grid', gap: 10 }}>
            <div style={{ fontSize: 13, fontWeight: 800, color:'var(--text)' }}>Time Graph (Riwayat RSSI)</div>
            <div style={{ fontSize: 11.5, color:'var(--muted)' }}>Menampilkan hingga 5 AP terkuat dari hasil filter (riwayat lokal selama sesi scan).</div>
            {timeGraph.series.length === 0 ? <EmptyState text="Belum ada data riwayat. Aktifkan auto scan atau tekan Scan." /> : (
              <div style={{ overflowX:'auto' }}>
                <svg viewBox={`0 0 700 260`} style={{ width:'100%', minWidth: 520, height: 260, display:'block', background:'rgba(0,0,0,0.15)', borderRadius: 12, border:'1px solid var(--border-subtle)' }}>
                  {[ -30,-50,-70,-90 ].map((dbm, i) => {
                    const y = 20 + ((dbm - (-30)) / (-90 - (-30))) * 200;
                    return <g key={i}><line x1={40} y1={y} x2={680} y2={y} stroke="rgba(255,255,255,0.08)" /><text x={6} y={y+4} fill="rgba(255,255,255,0.45)" fontSize="10">{dbm}</text></g>;
                  })}
                  {timeGraph.series.map((serie, idx) => {
                    const colors = ['#00e5ff','#84cc16','#facc15','#fb7185','#a78bfa'];
                    const color = colors[idx % colors.length];
                    const pts = serie.map((v, i) => {
                      const x = 40 + (i * (640 / Math.max(1, (timeGraph.maxLen - 1))));
                      const y = 20 + ((v - (-30)) / (-90 - (-30))) * 200;
                      return `${x},${Math.max(20, Math.min(220, y))}`;
                    }).join(' ');
                    return <g key={idx}><polyline fill="none" stroke={color} strokeWidth="2.2" points={pts} />{serie.length>0 && <circle cx={40 + ((serie.length-1) * (640 / Math.max(1,(timeGraph.maxLen-1))))} cy={Math.max(20, Math.min(220, 20 + ((serie[serie.length-1]-(-30))/(-90-(-30)))*200))} r="3" fill={color} />}</g>;
                  })}
                </svg>
                <div style={{ display:'flex', gap: 10, flexWrap:'wrap', marginTop: 8 }}>
                  {timeGraph.labels.map((l, i) => {
                    const colors = ['#00e5ff','#84cc16','#facc15','#fb7185','#a78bfa'];
                    return <span key={i} style={{ fontSize: 11, color: colors[i % colors.length], display:'inline-flex', alignItems:'center', gap: 6 }}><span style={{ width:10,height:10,borderRadius:999,background:colors[i%colors.length], display:'inline-block' }} />{l || '(hidden)'}</span>;
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        <div style={{ display: 'grid', gap: 10 }}>
          {filtered.length === 0 && !loading ? <EmptyState text="Tidak ada jaringan Wi-Fi terdeteksi. Pastikan izin lokasi aktif, GPS/Wi-Fi menyala, lalu tekan Scan." /> : null}
          {(view === 'ap' || view === 'graph' || view === 'rating') && filtered.map((n, idx) => {
            const q = dbmLevel(n.rssi);
            const sec = n._sec;
            const active = (selectedNet && (selectedNet.bssid || selectedNet.ssid) === (n.bssid || n.ssid));
            return (
              <button key={`${n.bssid}-${idx}`} onClick={() => setSelected(n.bssid || n.ssid)} style={{ textAlign:'left', padding: 14, borderRadius: 14, border: `1px solid ${active ? 'color-mix(in srgb, var(--accent) 40%, transparent)' : 'var(--border-subtle)'}`, background: active ? 'color-mix(in srgb, var(--accent) 8%, transparent)' : 'rgba(255,255,255,0.02)', cursor:'pointer' }}>
                <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', minWidth: 0 }}>
                    <div style={{ width: 38, height: 38, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', background: `${q.color}18`, border: `1px solid ${q.color}33`, flexShrink: 0 }}>
                      {n.rssi > -70 ? <Wifi size={18} color={q.color} /> : <WifiOff size={18} color={q.color} />}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 800, color: 'var(--text)', fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {n.ssid || <span style={{ color: 'var(--muted)', fontStyle: 'italic' }}>(Hidden SSID)</span>}
                      </div>
                      {!compactView && <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 3, fontFamily: 'var(--mono)', wordBreak:'break-all' }}>{n.bssid}{n._vendor ? ` • ${n._vendor}` : ''}</div>}
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                        <span className="chip">{bandLabel(n.frequency)} • CH {n._ch || '-'}</span>
                        {!compactView && <span className="chip">{n.frequency} MHz</span>}
                        {!compactView && <span className="chip">{n.bandwidth || channelWidth(n.frequency)}</span>}
                        <span className="chip" style={{ color: sec.tone, borderColor: `color-mix(in srgb, ${sec.tone} 35%, transparent)` }}>{sec.label}</span>
                        {!compactView && <span className="chip">~{n._dist}</span>}
                      </div>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div style={{ fontWeight: 900, color: q.color, fontSize: 18, fontFamily: 'var(--mono)' }}>{n.rssi} dBm</div>
                    <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>{q.label} • {n._score}%</div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {selectedNet && view !== 'snap' && (
          <div className="card-soft" style={{ padding: 12, display:'grid', gap: 10 }}>
            <div style={{ display:'flex', justifyContent:'space-between', gap: 10, alignItems:'center', flexWrap:'wrap' }}>
              <div style={{ fontSize: 13, fontWeight: 800, color:'var(--text)' }}>Detail AP Terpilih</div>
              <div style={{ display:'flex', gap: 8, flexWrap:'wrap' }}>
                <button className="btn-ghost" style={{ padding:'7px 10px', display:'inline-flex', gap:6, alignItems:'center' }} onClick={copySelected}><Copy size={14}/> Copy</button>
                <button className="btn-ghost" style={{ padding:'7px 10px', display:'inline-flex', gap:6, alignItems:'center' }} onClick={() => shareText(`${selectedNet.ssid} (${selectedNet.bssid}) ${selectedNet.rssi} dBm CH${selectedNet._ch}`)}><Share2 size={14}/> Share</button>
              </div>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(160px, 1fr))', gap: 10 }}>
              <Metric label="SSID" value={selectedNet.ssid || '(Hidden)'} sub={selectedNet._vendor || 'Vendor tidak diketahui'} />
              <Metric label="BSSID" value={selectedNet.bssid || '-'} sub="MAC Access Point" />
              <Metric label="Sinyal" value={`${selectedNet.rssi} dBm`} sub={`${selectedNet._score}% • ${dbmLevel(selectedNet.rssi).label}`} tone={dbmLevel(selectedNet.rssi).color} />
              <Metric label="Channel / Band" value={`CH ${selectedNet._ch || '-'}`} sub={`${bandLabel(selectedNet.frequency)} • ${selectedNet.frequency} MHz`} />
              <Metric label="Keamanan" value={selectedNet._sec.label} sub={selectedNet._sec.note} tone={selectedNet._sec.tone} />
              <Metric label="Jarak (Estimasi)" value={selectedNet._dist} sub={`Bandwidth: ${selectedNet.bandwidth || channelWidth(selectedNet.frequency)}`} />
              {(() => {
                const m = channelMeta(selectedNet._ch, selectedNet._band);
                return (
                  <Metric
                    label="Info Regulasi Channel"
                    value={m.dfs ? 'DFS' : m.nonOverlapping ? 'Non-Overlap' : m.unii || '-'}
                    sub={[m.unii, m.maxWidthMhz ? `maks ${m.maxWidthMhz} MHz` : ''].filter(Boolean).join(' • ') || 'Tidak diketahui'}
                    tone={m.dfs ? 'var(--warn)' : 'var(--accent)'}
                  />
                );
              })()}
            </div>
          </div>
        )}

        {view === 'compare' && (() => {
          const keyOf = (n: WifiRow) => n.bssid || `${n.ssid}|${n.frequency}`;
          const options = filtered.map((n) => ({ value: keyOf(n), label: `${n.ssid || '(hidden)'} • ${n.bssid} • ${n._ch || '-'}` }));
          if (filtered.length < 2) return <EmptyState text="Butuh minimal 2 AP untuk dibandingkan. Ubah filter atau scan ulang." />;
          const a = filtered.find((n) => keyOf(n) === cmpA) || filtered[0];
          const b = filtered.find((n) => keyOf(n) === cmpB) || filtered[1] || filtered[0];
          const rowsCmp: { label: string; va: string; vb: string; better?: 'a' | 'b' | 'same' }[] = [
            { label: 'SSID', va: a.ssid || '(hidden)', vb: b.ssid || '(hidden)' },
            { label: 'BSSID', va: a.bssid || '-', vb: b.bssid || '-' },
            { label: 'Vendor', va: a._vendor || '-', vb: b._vendor || '-' },
            { label: 'RSSI', va: `${a.rssi} dBm`, vb: `${b.rssi} dBm`, better: a.rssi === b.rssi ? 'same' : a.rssi > b.rssi ? 'a' : 'b' },
            { label: 'Kualitas', va: `${a._score}%`, vb: `${b._score}%`, better: a._score === b._score ? 'same' : a._score > b._score ? 'a' : 'b' },
            { label: 'Band', va: bandLabel(a.frequency), vb: bandLabel(b.frequency) },
            { label: 'Channel', va: `CH ${a._ch || '-'}`, vb: `CH ${b._ch || '-'}` },
            { label: 'Frequency', va: `${a.frequency} MHz`, vb: `${b.frequency} MHz` },
            { label: 'Bandwidth', va: a.bandwidth || channelWidth(a.frequency), vb: b.bandwidth || channelWidth(b.frequency) },
            { label: 'Keamanan', va: `${a._sec.label} (${a._sec.score}/4)`, vb: `${b._sec.label} (${b._sec.score}/4)`, better: a._sec.score === b._sec.score ? 'same' : a._sec.score > b._sec.score ? 'a' : 'b' },
            { label: 'Estimasi Jarak', va: a._dist, vb: b._dist },
          ];
          const winsA = rowsCmp.filter((r) => r.better === 'a').length;
          const winsB = rowsCmp.filter((r) => r.better === 'b').length;
          const colorFor = (side: 'a' | 'b') => (r: { better?: 'a' | 'b' | 'same' }) => r.better === side ? 'var(--good)' : r.better && r.better !== 'same' ? 'var(--muted)' : 'var(--text)';
          return (
            <div className="card-soft" style={{ padding: 12, display:'grid', gap: 12 }}>
              <div style={{ fontSize: 13, fontWeight: 800, color:'var(--text)' }}>Bandingkan Dua Access Point</div>
              <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(min(100%,220px),1fr))', gap: 10 }}>
                <label style={{ display:'grid', gap: 6 }}>
                  <span style={{ fontSize: 11, color:'var(--muted)', fontWeight: 700 }}>AP A</span>
                  <CustomSelect value={keyOf(a)} onChange={(v) => setCmpA(v)} options={options} />
                </label>
                <label style={{ display:'grid', gap: 6 }}>
                  <span style={{ fontSize: 11, color:'var(--muted)', fontWeight: 700 }}>AP B</span>
                  <CustomSelect value={keyOf(b)} onChange={(v) => setCmpB(v)} options={options} />
                </label>
              </div>
              <div style={{ display:'grid', gridTemplateColumns:'1.1fr 1fr 1fr', gap: 8, fontSize: 12 }}>
                <div style={{ color:'var(--muted)', fontWeight: 700 }}>Metrik</div>
                <div style={{ color:'var(--accent)', fontWeight: 800, wordBreak:'break-word' }}>{a.ssid || '(hidden)'}</div>
                <div style={{ color:'var(--accent)', fontWeight: 800, wordBreak:'break-word' }}>{b.ssid || '(hidden)'}</div>
                {rowsCmp.map((r) => (
                  <div key={r.label} style={{ display:'contents' }}>
                    <div style={{ color:'var(--muted)', padding:'6px 0', borderTop:'1px solid var(--border-subtle)' }}>{r.label}</div>
                    <div style={{ padding:'6px 0', borderTop:'1px solid var(--border-subtle)', color: colorFor('a')(r), fontWeight: r.better === 'a' ? 800 : 600, wordBreak:'break-word' }}>{r.va}{r.better === 'a' ? ' ✓' : ''}</div>
                    <div style={{ padding:'6px 0', borderTop:'1px solid var(--border-subtle)', color: colorFor('b')(r), fontWeight: r.better === 'b' ? 800 : 600, wordBreak:'break-word' }}>{r.vb}{r.better === 'b' ? ' ✓' : ''}</div>
                  </div>
                ))}
              </div>
              <div className="card-soft" style={{ padding: 10, fontSize: 12, color:'var(--text)' }}>
                Kesimpulan: <b style={{ color: winsA === winsB ? 'var(--muted)' : winsA > winsB ? 'var(--good)' : 'var(--warn)' }}>{winsA === winsB ? 'Seimbang' : winsA > winsB ? `${a.ssid || a.bssid} unggul (${winsA}–${winsB})` : `${b.ssid || b.bssid} unggul (${winsB}–${winsA})`}</b> berdasarkan sinyal, kualitas, dan keamanan.
              </div>
            </div>
          );
        })()}

        {view === 'vendor' && (
          <div className="card-soft" style={{ padding: 12, display:'grid', gap: 10 }}>
            <div style={{ fontSize: 13, fontWeight: 800, color:'var(--text)' }}>Vendor / OUI Lookup</div>
            <div style={{ fontSize: 12, color:'var(--muted)' }}>Deteksi vendor dari BSSID (OUI prefix) untuk hasil scan saat ini.</div>
            <div style={{ fontSize: 11, color:'var(--muted2)' }}>Database OUI lokal: {ouiDbSize().toLocaleString('id-ID')} prefix (offline)</div>
            <div style={{ display:'grid', gap: 8 }}>
              {filtered.slice(0,80).map((n,idx)=>(
                <div key={idx} style={{ display:'flex', justifyContent:'space-between', gap:10, padding:'8px 0', borderBottom:'1px solid var(--border-subtle)', flexWrap:'wrap' }}>
                  <div style={{ minWidth:0 }}>
                    <div style={{ fontSize:12, fontWeight:700, color:'var(--text)', wordBreak:'break-word' }}>{n.ssid || '(hidden)'}</div>
                    <div style={{ fontSize:11, color:'var(--muted)', fontFamily:'ui-monospace,monospace' }}>{n.bssid}</div>
                  </div>
                  <div style={{ fontSize:12, color:n._vendor?'var(--accent)':'var(--muted)', fontWeight:700 }}>{n._vendor || 'Unknown'}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {view === 'snap' && (
          <div className="card-soft" style={{ padding: 12, display:'grid', gap: 10 }}>
            <div style={{ display:'flex', justifyContent:'space-between', gap:8, alignItems:'center', flexWrap:'wrap' }}>
              <div style={{ fontSize: 13, fontWeight: 800, color:'var(--text)' }}>Snapshot Scan ({snapshots.length})</div>
              <div style={{ display:'flex', gap: 6, flexWrap:'wrap', alignItems:'center' }}>
                <button className="btn-ghost" onClick={() => exportSnapshots()} style={{ padding:'6px 10px', display:'inline-flex', gap:5, alignItems:'center' }}><Download size={13}/> Export</button>
                <button className="btn-ghost" onClick={() => pickJsonFile(importSnapshotsFile, 'Import Snapshot')} style={{ padding:'6px 10px', display:'inline-flex', gap:5, alignItems:'center' }}><Upload size={13}/> Import</button>
                {snapshots.length > 0 && (
                  <button className="btn-ghost" style={{ padding:'6px 10px', color:'var(--bad)' }} onClick={() => { setSnapshots([]); setOpenSnapId(''); setViewingSnapshotId(''); }}><Trash2 size={13}/> Hapus Semua</button>
                )}
              </div>
            </div>
            <div style={{ display:'flex', gap: 8, flexWrap:'wrap', alignItems:'center' }}>
              <input className="input" style={{ flex:'1 1 200px' }} value={snapLabel} onChange={(e) => setSnapLabel(e.target.value)} placeholder="Label snapshot (opsional), mis. Lantai 1" />
              <button className="btn-primary" onClick={saveSnapshot} style={{ padding:'8px 12px' }}>Simpan Snapshot Saat Ini</button>
            </div>
            {snapshots.length === 0 ? (
              <EmptyState text="Belum ada snapshot. Simpan hasil scan untuk membandingkan kondisi Wi-Fi dari waktu ke waktu." />
            ) : snapshots.map((s) => {
              const isOpen = openSnapId === s.id;
              const diff = isOpen ? compareNetworks(s.networks, liveNetworks) : null;
              return (
                <div key={s.id} className="card-soft" style={{ padding: 10, display:'grid', gap: 8 }}>
                  <div style={{ display:'flex', justifyContent:'space-between', gap: 8, flexWrap:'wrap', alignItems:'center' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 12.5, fontWeight: 800, color:'var(--text)', wordBreak:'break-word' }}>
                        {s.label} {s.legacy && <span className="chip" style={{ color:'var(--warn)' }}>legacy</span>}
                      </div>
                      <div style={{ fontSize: 11, color:'var(--muted)', marginTop: 2 }}>{new Date(s.ts).toLocaleString()} • {s.summary.count} AP • terkuat {s.summary.bestSsid} ({s.summary.bestRssi} dBm) • {s.summary.open} terbuka • 2.4G:{s.summary.bands['2.4']} 5G:{s.summary.bands['5']} 6G:{s.summary.bands['6']}</div>
                    </div>
                    <div style={{ display:'flex', gap: 5, flexWrap:'wrap' }}>
                      <button className="btn-ghost" style={{ padding:'5px 8px', fontSize: 11, display:'inline-flex', gap:4, alignItems:'center' }} onClick={() => setOpenSnapId(isOpen ? '' : s.id)}><Eye size={12}/> {isOpen ? 'Tutup' : 'Lihat'}</button>
                      <button className="btn-ghost" style={{ padding:'5px 8px', fontSize: 11, display:'inline-flex', gap:4, alignItems:'center' }} disabled={!s.networks.length} onClick={() => restoreSnapshot(s)}><RotateCcw size={12}/> Muat</button>
                      <button className="btn-ghost" style={{ padding:'5px 8px', fontSize: 11, display:'inline-flex', gap:4, alignItems:'center' }} onClick={() => exportSnapshots([s])}><Download size={12}/></button>
                      <button className="btn-ghost" style={{ padding:'5px 8px', fontSize: 11, color:'var(--bad)' }} onClick={() => deleteSnapshot(s.id)}><Trash2 size={12}/></button>
                    </div>
                  </div>
                  {isOpen && (
                    <div style={{ display:'grid', gap: 8 }}>
                      {s.networks.length === 0 ? (
                        <div style={{ fontSize: 11.5, color:'var(--muted)' }}>Snapshot legacy hanya menyimpan ringkasan metadata, tanpa daftar AP lengkap.</div>
                      ) : (
                        <div style={{ overflowX:'auto' }}>
                          <table style={{ width:'100%', borderCollapse:'collapse', fontSize: 11.5 }}>
                            <thead><tr style={{ color:'var(--muted)', textAlign:'left' }}>
                              <th style={{ padding:'6px 5px' }}>SSID</th><th style={{ padding:'6px 5px' }}>BSSID</th><th style={{ padding:'6px 5px' }}>RSSI</th><th style={{ padding:'6px 5px' }}>CH</th><th style={{ padding:'6px 5px' }}>Security</th>
                            </tr></thead>
                            <tbody>
                              {s.networks.map((n, i) => (
                                <tr key={`${n.bssid}-${i}`} style={{ borderTop:'1px solid var(--border-subtle)' }}>
                                  <td style={{ padding:'6px 5px', fontWeight: 700 }}>{n.ssid || '(hidden)'}</td>
                                  <td style={{ padding:'6px 5px', fontFamily:'var(--mono)', fontSize: 10.5 }}>{n.bssid}</td>
                                  <td style={{ padding:'6px 5px' }}>{n.rssi} dBm</td>
                                  <td style={{ padding:'6px 5px' }}>{n.channel || channelFor(n.frequency) || '-'}</td>
                                  <td style={{ padding:'6px 5px' }}>{n.security || '-'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                      {s.networks.length > 0 && diff && (
                        <div className="card-soft" style={{ padding: 10, display:'grid', gap: 6 }}>
                          <div style={{ fontSize: 12, fontWeight: 800, color:'var(--text)' }}>Perbandingan vs Scan Live Terakhir</div>
                          {!liveNetworks.length ? (
                            <div style={{ fontSize: 11.5, color:'var(--muted)' }}>Belum ada data live untuk dibandingkan.</div>
                          ) : (
                            <>
                              <div style={{ display:'flex', gap: 6, flexWrap:'wrap' }}>
                                <span className="chip" style={{ color:'var(--good)' }}>+{diff.added.length} AP baru</span>
                                <span className="chip" style={{ color:'var(--bad)' }}>-{diff.removed.length} AP hilang</span>
                                <span className="chip" style={{ color:'var(--warn)' }}>~{diff.changed.length} berubah</span>
                              </div>
                              {diff.added.slice(0, 8).map((n, i) => <div key={`a${i}`} style={{ fontSize: 11.5, color:'var(--good)' }}>+ {n.ssid || '(hidden)'} • {n.bssid} • {n.rssi} dBm • CH {n.channel || '-'}</div>)}
                              {diff.removed.slice(0, 8).map((n, i) => <div key={`r${i}`} style={{ fontSize: 11.5, color:'var(--bad)' }}>- {n.ssid || '(hidden)'} • {n.bssid} • {n.rssi} dBm</div>)}
                              {diff.changed.slice(0, 8).map((c, i) => (
                                <div key={`c${i}`} style={{ fontSize: 11.5, color:'var(--muted)' }}>
                                  ~ {c.ssid} • {c.bssid}: RSSI {c.beforeRssi} → {c.afterRssi} dBm ({c.delta && c.delta > 0 ? '+' : ''}{c.delta}){c.beforeChannel !== c.afterChannel ? ` • CH ${c.beforeChannel} → ${c.afterChannel}` : ''}
                                </div>
                              ))}
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            <InfoNote>Snapshot menyimpan daftar AP lengkap (SSID, BSSID, RSSI, channel, frekuensi, keamanan, bandwidth) beserta ringkasan per band. Snapshot dapat diekspor/diimpor JSON, dimuat ulang ke analyzer (auto scan dijeda), dan dibandingkan dengan hasil scan live untuk melihat AP baru/hilang/perubahan RSSI & channel.</InfoNote>
          </div>
        )}

        <div style={{ fontSize: 11, color: 'var(--muted)', lineHeight: 1.7 }}>
          Fitur: scan AP, filter band/keamanan/RSSI, sort, grafik channel, rating & rencana channel (DFS/UNII/lebar kanal), time graph riwayat RSSI, detail AP, estimasi jarak, vendor/OUI lookup, bandingkan AP, export CSV/JSON, copy/share, snapshot lengkap (simpan/muat/export/import/bandingkan dengan scan live). Pada Android, hasil SSID/BSSID lengkap bergantung pada izin Lokasi dan Wi‑Fi/GPS aktif.
        </div>
      </div>
    </SectionCard>
  );
}
