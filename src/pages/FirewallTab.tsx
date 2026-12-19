import { useEffect, useMemo, useState } from 'react';
import { BarChart3, CheckCircle2, List, Lock, Play, RefreshCw, Search, Shield, Signal, Square, Trash2, Wifi, X } from 'lucide-react';
import { Toggle, EmptyState } from '../components/ui';
import { useFirewall } from '../hooks/useFirewall';
import FirewallProfilesBar from '../components/FirewallProfilesBar';
import { formatBytes, timeAgo } from '../lib/format';
import type { BlockedAttempt } from '../types';
import * as bridge from '../lib/bridge';

const appIconCache = new Map<string, string>();
function getCachedAppIcon(pkg: string): string {
  if (appIconCache.has(pkg)) return appIconCache.get(pkg) || '';
  const icon = bridge.getAppIcon(pkg);
  appIconCache.set(pkg, icon || '');
  return icon || '';
}

function AppIcon({ pkg, name }: { pkg: string; name: string }) {
  const [src, setSrc] = useState<string>(() => appIconCache.get(pkg) || '');
  useEffect(() => {
    if (src || appIconCache.has(pkg)) { if (!src && appIconCache.get(pkg)) setSrc(appIconCache.get(pkg) || ''); return; }
    let cancelled = false;
    const t = window.setTimeout(() => {
      const icon = getCachedAppIcon(pkg);
      if (!cancelled) setSrc(icon);
    }, 0);
    return () => { cancelled = true; window.clearTimeout(t); };
  }, [pkg, src]);

  if (src) {
    return <img src={src} alt="" loading="lazy" style={{ width: 34, height: 34, borderRadius: 10, objectFit: 'cover', background: 'var(--surface2)', border: '1px solid var(--border-subtle)', flexShrink: 0 }} />;
  }
  const letter = (name || pkg || '?').trim().charAt(0).toUpperCase() || '?';
  return <div style={{ width: 34, height: 34, borderRadius: 10, background: 'color-mix(in srgb, var(--accent) 14%, transparent)', border: '1px solid var(--border-subtle)', display:'flex', alignItems:'center', justifyContent:'center', fontWeight: 900, fontSize: 14, color: 'var(--accent)', flexShrink: 0 }}>{letter}</div>;
}

interface Props { onInfoClick?: () => void; }

function ShieldHeroIcon({ active }: { active: boolean }) {
  return (
    <div style={{ position: 'relative', width: 96, height: 96, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      {active && (
        <div
          className="radar-ping"
          style={{
            position: 'absolute',
            inset: 4,
            borderRadius: '50%',
            border: '2px solid color-mix(in srgb, var(--good) 45%, transparent)',
          }}
        />
      )}
      <div
        style={{
          width: 78,
          height: 78,
          borderRadius: '50%',
          background: active
            ? 'radial-gradient(circle, color-mix(in srgb, var(--good) 28%, transparent), transparent 72%)'
            : 'color-mix(in srgb, var(--surface-variant) 40%, transparent)',
          border: `1.5px solid ${active ? 'var(--good)' : 'var(--border)'}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Shield size={38} color={active ? 'var(--good)' : 'var(--muted)'} />
      </div>
    </div>
  );
}

export default function FirewallTab({ onInfoClick }: Props) {
  const { enabled, setEnabled, killSwitch, setKillSwitch, filtered, query, setQuery, loading, loadApps, toggleApp, applyRules, blockedCount, apps } = useFirewall();
  const [showEfficiency, setShowEfficiency] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [stats, setStats] = useState<Record<string, number>>({});
  const [attempts, setAttempts] = useState<BlockedAttempt[]>([]);

  const refreshStats = () => {
    setStats(bridge.getBlockedDataStats());
    setAttempts(bridge.getBlockedAttempts());
  };

  useEffect(() => {
    refreshStats();
    const onVpn = (e: Event) => {
      const ok = (e as CustomEvent<boolean>).detail;
      if (!ok) setEnabled(false);
      refreshStats();
    };
    window.addEventListener('mandala-vpn-result', onVpn);
    const id = window.setInterval(refreshStats, 4000);
    return () => {
      window.removeEventListener('mandala-vpn-result', onVpn);
      window.clearInterval(id);
    };
  }, [setEnabled]);

  const totalBytesSaved = useMemo(() => Object.values(stats).reduce((a, b) => a + b, 0), [stats]);

  // Sort blocked apps to top (exact Kotlin FirewallTab parity)
  const sortedApps = useMemo(() => {
    return [...filtered].sort((a, b) => {
      const ab = a.isBlockedWifi || a.isBlockedCellular ? 1 : 0;
      const bb = b.isBlockedWifi || b.isBlockedCellular ? 1 : 0;
      if (ab !== bb) return bb - ab;
      return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
    });
  }, [filtered]);

  return (
    <div className="fade-in" style={{ display: 'grid', gap: 16 }}>
      {/* 1. Master Shield Card */}
      <div
        className={enabled ? 'signal-hero-card' : 'card'}
        style={{ padding: 24, textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' }}
      >
        <ShieldHeroIcon active={enabled} />
        <div style={{ fontSize: 20, fontWeight: 900, color: enabled ? 'var(--good)' : 'var(--text)', marginTop: 12 }}>
          {enabled ? 'FIREWALL AKTIF' : 'FIREWALL NON-AKTIF'}
        </div>
        <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 6, maxWidth: 360, lineHeight: 1.55 }}>
          {enabled
            ? 'Melindungi koneksi internet perangkat secara lokal melalui VpnTunnel tanpa server pihak ketiga.'
            : 'Aktifkan firewall untuk membatasi akses internet aplikasi pilihan.'}
        </div>
        <button
          className={enabled ? 'btn-danger' : 'btn-primary'}
          onClick={() => setEnabled(!enabled)}
          style={{
            marginTop: 18,
            width: '100%',
            height: 48,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            fontSize: 14,
          }}
        >
          {enabled ? <><Square size={16} /> Matikan Firewall</> : <><Play size={16} /> Aktifkan Firewall</>}
        </button>
      </div>

      {/* 2. Global Kill Switch Card */}
      <div className="card" style={{ padding: 20 }}>
        <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text)', marginBottom: 14 }}>Kontrol &amp; Kustomisasi</div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: 14, color: killSwitch ? 'var(--warn)' : 'var(--text)' }}>
              <Lock size={17} color="var(--warn)" /> Global Kill Switch
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 3 }}>
              Blokir seluruh lalu lintas internet perangkat (kecuali MANDALA)
            </div>
          </div>
          <Toggle checked={killSwitch} onChange={setKillSwitch} label="Global Kill Switch" />
        </div>
      </div>

      {/* 3. Efisiensi & Log Blokir Action Buttons */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
        <button
          className="card"
          onClick={() => { refreshStats(); setShowEfficiency(true); }}
          style={{ height: 56, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontWeight: 800, fontSize: 13.5 }}
        >
          <BarChart3 size={19} color="var(--accent)" /> Efisiensi
        </button>
        <button
          className="card"
          onClick={() => { refreshStats(); setShowLog(true); }}
          style={{ height: 56, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontWeight: 800, fontSize: 13.5 }}
        >
          <List size={19} color="var(--warn)" /> Log Blokir
        </button>
      </div>

      {/* 4. Quick Profiles & Backup */}
      <FirewallProfilesBar apps={apps} onApplyApps={applyRules} />

      {/* 5. App Internet Access Selection */}
      <div className="card" style={{ padding: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 12 }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text)' }}>Akses Internet Aplikasi</div>
            <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2 }}>
              {apps.length} aplikasi · {blockedCount} memiliki aturan blokir
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            {onInfoClick && <button className="btn-ghost" onClick={onInfoClick} style={{ padding: '7px 10px', fontSize: 11.5 }}>Info</button>}
            <button className="btn-ghost" onClick={loadApps} style={{ padding: '8px 10px' }} title="Muat ulang daftar aplikasi">
              <RefreshCw size={14} className={loading ? 'spin' : ''} />
            </button>
          </div>
        </div>

        <div style={{ position: 'relative', marginBottom: 12 }}>
          <Search size={15} color="var(--muted)" style={{ position: 'absolute', left: 13, top: 14 }} />
          <input
            className="input"
            placeholder="Cari nama aplikasi atau package..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{ paddingLeft: 38, paddingRight: query ? 38 : 12 }}
          />
          {query && (
            <button onClick={() => setQuery('')} title="Hapus pencarian" style={{ position:'absolute', right: 10, top: 10, width: 28, height: 28, borderRadius: 8, display:'flex', alignItems:'center', justifyContent:'center', color:'var(--muted)' }}>
              <X size={14} />
            </button>
          )}
        </div>
        <div style={{ fontSize: 11.5, color: 'var(--muted2)', marginBottom: 10 }}>
          Menampilkan {sortedApps.length} dari {apps.length} aplikasi{query ? ` untuk "${query}"` : ''}.
        </div>

        <div style={{ display: 'grid', gap: 8, maxHeight: 540, overflow: 'auto', paddingRight: 2 }}>
          {sortedApps.length === 0 ? (
            <EmptyState text={loading ? 'Memuat daftar aplikasi...' : 'Tidak ada aplikasi yang cocok.'} />
          ) : (
            sortedApps.map((app) => {
              const hasBlock = app.isBlockedWifi || app.isBlockedCellular;
              return (
                <div
                  key={app.packageName}
                  className="card-soft"
                  style={{
                    padding: 12,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    borderColor: hasBlock ? 'color-mix(in srgb, var(--bad) 40%, transparent)' : undefined,
                  }}
                >
                  <div style={{ display:'flex', alignItems:'center', gap: 10, minWidth: 0, flex: 1 }}>
                    <AppIcon pkg={app.packageName} name={app.name} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontWeight: 800, fontSize: 13.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: 'var(--text)' }}>
                        {app.name}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--muted2)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: 2 }}>
                        {app.packageName}
                      </div>
                      {app.isSystem && <span className="chip" style={{ marginTop: 6, fontSize: 9.5 }}>Sistem</span>}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                    <button
                      onClick={() => toggleApp(app.packageName, 'wifi')}
                      title={app.isBlockedWifi ? 'Wi-Fi Diblokir' : 'Wi-Fi Diizinkan'}
                      style={{
                        padding: '8px 10px',
                        borderRadius: 12,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        fontSize: 11,
                        fontWeight: 800,
                        border: `1px solid ${app.isBlockedWifi ? 'var(--bad)' : 'var(--good)'}`,
                        color: app.isBlockedWifi ? 'var(--bad)' : 'var(--good)',
                        background: app.isBlockedWifi
                          ? 'color-mix(in srgb, var(--bad) 12%, transparent)'
                          : 'color-mix(in srgb, var(--good) 12%, transparent)',
                      }}
                    >
                      <Wifi size={13} /> {app.isBlockedWifi ? 'Blok' : 'OK'}
                    </button>
                    <button
                      onClick={() => toggleApp(app.packageName, 'cell')}
                      title={app.isBlockedCellular ? 'Seluler Diblokir' : 'Seluler Diizinkan'}
                      style={{
                        padding: '8px 10px',
                        borderRadius: 12,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        fontSize: 11,
                        fontWeight: 800,
                        border: `1px solid ${app.isBlockedCellular ? 'var(--bad)' : 'var(--good)'}`,
                        color: app.isBlockedCellular ? 'var(--bad)' : 'var(--good)',
                        background: app.isBlockedCellular
                          ? 'color-mix(in srgb, var(--bad) 12%, transparent)'
                          : 'color-mix(in srgb, var(--good) 12%, transparent)',
                      }}
                    >
                      <Signal size={13} /> {app.isBlockedCellular ? 'Blok' : 'OK'}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Efficiency Modal */}
      {showEfficiency && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
          onClick={() => setShowEfficiency(false)}
        >
          <div className="card fade-in" style={{ width: 'min(480px, 100%)', maxHeight: '80vh', overflow: 'auto', padding: 20 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div style={{ fontSize: 17, fontWeight: 900 }}>Efisiensi Penghematan Data</div>
              <button className="btn-ghost" onClick={() => setShowEfficiency(false)} style={{ padding: 6 }}><X size={16} /></button>
            </div>
            <div className="signal-hero-card" style={{ padding: 18, textAlign: 'center', marginBottom: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--muted)' }}>TOTAL DATA DIHEMAT</div>
              <div style={{ fontSize: 32, fontWeight: 900, color: 'var(--accent)', marginTop: 4 }}>{formatBytes(totalBytesSaved)}</div>
            </div>
            <div style={{ display: 'grid', gap: 6, marginBottom: 14 }}>
              {Object.keys(stats).length === 0 ? (
                <EmptyState text="Belum ada statistik data yang diblokir." />
              ) : (
                Object.entries(stats)
                  .sort((a, b) => b[1] - a[1])
                  .map(([pkg, bytes]) => (
                    <div key={pkg} className="row-divider">
                      <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text)', wordBreak: 'break-all' }}>{pkg}</span>
                      <span style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--accent)', fontFamily: 'ui-monospace, monospace', whiteSpace: 'nowrap' }}>
                        {formatBytes(bytes)}
                      </span>
                    </div>
                  ))
              )}
            </div>
            <button
              className="btn-ghost"
              onClick={() => { bridge.clearBlockedDataStats(); refreshStats(); }}
              style={{ width: '100%', color: 'var(--bad)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
            >
              <Trash2 size={14} /> Reset Statistik
            </button>
          </div>
        </div>
      )}

      {/* Blocked Attempts Log Modal */}
      {showLog && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
          onClick={() => setShowLog(false)}
        >
          <div className="card fade-in" style={{ width: 'min(480px, 100%)', maxHeight: '80vh', overflow: 'auto', padding: 20 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div style={{ fontSize: 17, fontWeight: 900 }}>Log Percobaan Diblokir ({attempts.length})</div>
              <button className="btn-ghost" onClick={() => setShowLog(false)} style={{ padding: 6 }}><X size={16} /></button>
            </div>
            <div style={{ display: 'grid', gap: 8, marginBottom: 14 }}>
              {attempts.length === 0 ? (
                <div style={{ padding: 24, textAlign: 'center' }}>
                  <CheckCircle2 size={38} color="var(--good)" style={{ opacity: 0.6, marginBottom: 8 }} />
                  <EmptyState text="Belum ada aktivitas yang diblokir." />
                </div>
              ) : (
                attempts.map((a) => (
                  <div key={a.id} className="card-soft" style={{ padding: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <span style={{ fontWeight: 800, fontSize: 13 }}>{a.appName}</span>
                      <span style={{ fontSize: 11, color: 'var(--warn)', fontWeight: 700 }}>{timeAgo(a.timestamp)}</span>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--muted2)', marginTop: 2, wordBreak: 'break-all' }}>{a.packageName}</div>
                  </div>
                ))
              )}
            </div>
            <button
              className="btn-ghost"
              onClick={() => { bridge.clearBlockedAttempts(); refreshStats(); }}
              style={{ width: '100%', color: 'var(--bad)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
            >
              <Trash2 size={14} /> Bersihkan Log
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
