import CustomSelect from './CustomSelect';
import { useEffect, useMemo, useState } from 'react';
import { Download, Radar, RefreshCw, Search, Wifi, Settings, MapPin } from 'lucide-react';
import { SectionCard, EmptyState, Chip, Metric } from './ui';
import type { WifiNetwork } from '../types';
import { getWifiScan } from '../lib/bridge';
import * as bridge from '../lib/bridge';
import { dbmLevel } from '../lib/format';
import WifiChannelChart from './WifiChannelChart';

function freqBand(freq: number) {
  if (!freq) return '-';
  if (freq > 5000) return '5 GHz';
  if (freq > 2400) return '2.4 GHz';
  return `${freq} MHz`;
}
function bandKey(freq: number): 'all' | '2.4' | '5' {
  if (freq > 5000) return '5';
  if (freq > 2400) return '2.4';
  return 'all';
}

function securityAudit(sec: string) {
  const s = (sec || '').toUpperCase();
  if (!s || s === 'UNKNOWN') return { label: 'Unknown', tone: 'var(--muted)', note: 'Tipe keamanan tidak terbaca.' };
  if (s.includes('WPA3')) return { label: 'Aman (WPA3)', tone: 'var(--good)', note: 'Enkripsi modern.' };
  if (s.includes('WPA2') || s.includes('WPA')) return { label: 'Cukup Aman', tone: '#84cc16', note: 'Gunakan password kuat & nonaktifkan WPS bila perlu.' };
  if (s.includes('WEP')) return { label: 'Risiko Tinggi (WEP)', tone: 'var(--bad)', note: 'WEP lemah; sebaiknya upgrade ke WPA2/WPA3.' };
  if (s.includes('OPEN') || s.includes('NONE') || s.includes('ESS')) return { label: 'Risiko Tinggi (Open)', tone: 'var(--bad)', note: 'Jaringan terbuka; hindari transaksi sensitif tanpa VPN.' };
  return { label: 'Perlu Cek', tone: 'var(--warn)', note: 'Periksa konfigurasi keamanan router.' };
}


export default function WifiAnalyzerCard() {
  const [nets, setNets] = useState<WifiNetwork[]>([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [band, setBand] = useState<'all' | '2.4' | '5'>('all');
  const [sortBy, setSortBy] = useState<'rssi' | 'channel' | 'ssid'>('rssi');
  const [lastScan, setLastScan] = useState<number | null>(null);

  const scan = async () => {
    setLoading(true);
    try {
      const list = await getWifiScan();
      setNets([...list]);
      setLastScan(Date.now());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { scan(); }, []);
  useEffect(() => {
    const id = window.setInterval(() => { scan(); }, 15000);
    return () => window.clearInterval(id);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = nets.filter(n => {
      if (band !== 'all' && bandKey(n.frequency) !== band) return false;
      if (!q) return true;
      return (n.ssid || '').toLowerCase().includes(q) || (n.bssid || '').toLowerCase().includes(q) || String(n.channel).includes(q);
    });
    list.sort((a,b) => {
      if (sortBy === 'rssi') return b.rssi - a.rssi;
      if (sortBy === 'channel') return (a.channel || 999) - (b.channel || 999) || b.rssi - a.rssi;
      return (a.ssid || 'zzz').localeCompare(b.ssid || 'zzz');
    });
    return list;
  }, [nets, query, band, sortBy]);

  const stats = useMemo(() => {
    const total = nets.length;
    const g24 = nets.filter(n => bandKey(n.frequency) === '2.4').length;
    const g5 = nets.filter(n => bandKey(n.frequency) === '5').length;
    const best = [...nets].sort((a,b)=>b.rssi-a.rssi)[0];
    const risky = nets.filter(n => {
      const t = securityAudit(n.security).label;
      return t.startsWith('Risiko Tinggi');
    }).length;
    return { total, g24, g5, risky, bestRssi: best?.rssi ?? null };
  }, [nets]);

  const channels = new Map<number, number>();
  for (const n of filtered) {
    const ch = n.channel || 0;
    if (ch > 0) channels.set(ch, (channels.get(ch) || 0) + 1);
  }
  const channelEntries = [...channels.entries()].sort((a,b) => a[0]-b[0]).slice(0, 24);

  const exportJson = () => {
    const payload = {
      scannedAt: lastScan,
      networks: filtered.map(n => ({ ...n, audit: securityAudit(n.security) })),
      summary: {
        total: stats.total,
        risky: stats.risky,
        bestRssi: stats.bestRssi,
      }
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'mandala-wifi-audit.json'; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <SectionCard
      title="Wi-Fi Analyzer (Scan Sekitar)"
      icon={<Radar size={16} />}
      right={
        <div style={{ display:'flex', gap:8 }}>
          <button className="btn-ghost" onClick={exportJson} style={{ padding: '8px 10px' }} title="Export JSON"><Download size={14} /></button>
          <button className="btn-ghost" onClick={scan} style={{ padding: '8px 10px', display:'inline-flex', alignItems:'center', gap:8 }}><RefreshCw size={14} className={loading ? 'spin' : ''} /> Scan</button>
        </div>
      }
    >
      <div style={{ marginBottom: 12, fontSize: 12, color: 'var(--muted)', lineHeight: 1.7 }}>
        Scan legal jaringan Wi-Fi sekitar (SSID/BSSID/RSSI/channel/security). Di browser tampil data demo untuk preview; di Android memakai hasil scan perangkat (izin lokasi diperlukan).
      </div>
      <div style={{ display:'flex', gap:8, flexWrap:'wrap', marginBottom: 12 }}>
        <button className="btn-ghost" onClick={() => bridge.requestLocationPermission()} style={{ padding:'8px 10px', display:'inline-flex', alignItems:'center', gap:6 }}><MapPin size={14}/> Izin Lokasi</button>
        <button className="btn-ghost" onClick={() => bridge.openNetworkSettings()} style={{ padding:'8px 10px', display:'inline-flex', alignItems:'center', gap:6 }}><Settings size={14}/> Pengaturan Wi-Fi</button>
      </div>

      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(120px, 1fr))', gap:10, marginBottom: 12 }}>
        <Metric label="Total" value={stats.total} sub="Jaringan" />
        <Metric label="2.4 GHz" value={stats.g24} sub="Jaringan" />
        <Metric label="5 GHz" value={stats.g5} sub="Jaringan" />
        <Metric label="Risiko Tinggi" value={stats.risky} sub="Open/WEP" tone={stats.risky > 0 ? 'var(--bad)' : 'var(--good)'} />
        <Metric label="Sinyal Terbaik" value={stats.bestRssi != null ? `${stats.bestRssi} dBm` : '-'} sub={lastScan ? new Date(lastScan).toLocaleTimeString('id-ID') : '-'} />
      </div>

      <div style={{ display:'flex', gap:10, flexWrap:'wrap', marginBottom: 12 }}>
        <div style={{ position:'relative', flex:'1 1 220px' }}>
          <Search size={15} color="var(--muted2)" style={{ position:'absolute', left:12, top:12 }} />
          <input className="input" placeholder="Cari SSID / BSSID / channel..." value={query} onChange={e=>setQuery(e.target.value)} style={{ paddingLeft: 36 }} />
        </div>
        <CustomSelect
          value={band}
          onChange={(v)=>setBand(v as any)}
          options={[
            { value: 'all', label: 'Semua Band' },
            { value: '2.4', label: '2.4 GHz' },
            { value: '5', label: '5 GHz' },
          ]}
          style={{ width: 150, flex: '0 0 150px' }}
        />
        <CustomSelect
          value={sortBy}
          onChange={(v)=>setSortBy(v as any)}
          options={[
            { value: 'rssi', label: 'Sort: Sinyal' },
            { value: 'channel', label: 'Sort: Channel' },
            { value: 'ssid', label: 'Sort: SSID' },
          ]}
          style={{ width: 160, flex: '0 0 160px' }}
        />
      </div>

      {(stats.total > 0) && (
        <div className="card-soft" style={{ padding: 12, marginBottom: 12, border:'1px solid var(--border-subtle)' }}>
          <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--accent)', marginBottom: 8, textTransform:'uppercase' }}>Audit Keamanan (Defensif)</div>
          <div style={{ display:'grid', gap: 6, fontSize: 12, color: 'var(--muted)', lineHeight: 1.6 }}>
            <div>• Jaringan berisiko tinggi (Open/WEP): <b style={{ color: stats.risky > 0 ? 'var(--bad)' : 'var(--good)' }}>{stats.risky}</b></div>
            <div>• Rekomendasi: gunakan WPA2/WPA3, password kuat, nonaktifkan WPS, dan hindari transaksi sensitif pada Wi‑Fi terbuka.</div>
            <div>• Catatan: fitur ini hanya audit/diagnostik legal untuk jaringan Anda sendiri.</div>
          </div>
        </div>
      )}

      {channelEntries.length > 0 && (
        <div className="card-soft" style={{ padding: 12, marginBottom: 12 }}>
          <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--accent)', marginBottom: 8, textTransform:'uppercase' }}>Sebaran Channel (hasil filter)</div>
          <div style={{ display:'flex', gap:8, alignItems:'flex-end', minHeight: 72, overflowX:'auto' }}>
            {channelEntries.map(([ch, count]) => (
              <div key={ch} style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:6, minWidth: 28 }}>
                <div style={{ fontSize: 10, color:'var(--muted)' }}>{count}</div>
                <div style={{ width: 22, height: Math.max(10, count * 18), borderRadius: 6, background: 'linear-gradient(180deg,var(--accent),#2563eb)' }} />
                <div style={{ fontSize: 10, color:'var(--muted2)' }}>{ch}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <WifiChannelChart networks={nets} />
      <div style={{ marginTop: 12 }} />
      {filtered.length === 0 ? (
        <EmptyState text={loading ? 'Memindai jaringan Wi-Fi...' : 'Tidak ada jaringan yang cocok.'} />
      ) : (
        <div style={{ display: 'grid', gap: 8 }}>
          {filtered.map((n, i) => {
            const lvl = dbmLevel(n.rssi);
            const quality = Math.max(0, Math.min(100, Math.round(((n.rssi - -100) / 70) * 100)));
            return (
              <div key={n.bssid + i} className="card-soft" style={{ padding: 12, display:'grid', gridTemplateColumns:'1fr auto', gap: 10, alignItems:'center' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                    <Wifi size={14} color={lvl.color} />
                    <div style={{ fontWeight: 700, fontSize: 14, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{n.ssid || '(Hidden SSID)'}</div>
                  </div>
                  <div style={{ fontSize: 11, color:'var(--muted)', marginTop: 4, wordBreak:'break-all' }}>{n.bssid}</div>
                  <div style={{ display:'flex', gap:6, flexWrap:'wrap', marginTop: 8 }}>
                    <Chip>{freqBand(n.frequency)}</Chip>
                    <Chip>CH {n.channel || '-'}</Chip>
                    <Chip>{n.frequency ? `${n.frequency} MHz` : '-'}</Chip>
                    <Chip>{n.security || 'Unknown'}</Chip>
                    {(() => { const a = securityAudit(n.security); return <Chip tone={a.tone}>{a.label}</Chip>; })()}
                  </div>
                  {(() => { const a = securityAudit(n.security); return <div style={{ marginTop: 6, fontSize: 10.5, color: a.tone, lineHeight: 1.5 }}>{a.note}</div>; })()}
                  <div style={{ marginTop: 8 }}>
                    <div className="progress-track" style={{ height: 6 }}><div className="progress-fill" style={{ width: `${quality}%`, background: `linear-gradient(90deg, ${lvl.color}, var(--accent))` }} /></div>
                  </div>
                </div>
                <div style={{ textAlign:'right', minWidth: 84 }}>
                  <div style={{ fontWeight: 800, color: lvl.color }}>{n.rssi} dBm</div>
                  <div style={{ fontSize: 11, color:'var(--muted)', marginTop: 4 }}>{lvl.label}</div>
                  <div style={{ fontSize: 11, color:'var(--muted2)', marginTop: 4 }}>{quality}%</div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </SectionCard>
  );
}
