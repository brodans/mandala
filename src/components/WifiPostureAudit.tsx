import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Copy,
  Radar,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { WifiNetwork } from '../types';
import { SectionCard, Metric, EmptyState, InfoNote, Chip } from './ui';
import {
  getWifiScan,
  hasPermission,
  isNativeAndroid,
  requestLocationPermission,
  shareText,
} from '../lib/bridge';
import {
  auditScan,
  gradeColor,
  severityColor,
  severityLabel,
  type NetworkAudit,
  type ScanAudit,
} from '../lib/wifiAudit';
import { bandLabel } from '../lib/wifiAnalysis';
import { dbmLevel } from '../lib/format';
import { showToast } from '../lib/toast';

type FilterKey = 'all' | 'weak' | 'open' | 'wps';
type SortKey = 'risk' | 'signal' | 'ssid';

interface AuditedRow extends NetworkAudit {
  key: string;
}

function rowKey(n: WifiNetwork): string {
  return `${n.bssid || '?'}|${n.frequency}|${n.ssid || '?'}`;
}

function defaultSecurityProfile(a: NetworkAudit): string {
  const c = a.caps;
  if (c.wpa3) return 'WPA3';
  if (c.wpa2) return 'WPA2';
  if (c.wpa) return 'WPA';
  if (c.wep) return 'WEP';
  if (c.open) return 'Terbuka';
  return 'Tidak diketahui';
}

export default function WifiPostureAudit() {
  const [networks, setNetworks] = useState<WifiNetwork[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [updatedAt, setUpdatedAt] = useState(0);
  const [filter, setFilter] = useState<FilterKey>('all');
  const [sortBy, setSortBy] = useState<SortKey>('risk');
  const [selectedKey, setSelectedKey] = useState('');

  const locationGranted = !isNativeAndroid() || hasPermission('android.permission.ACCESS_FINE_LOCATION');

  const runScan = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getWifiScan();
      setNetworks(Array.isArray(data) ? data : []);
      setUpdatedAt(Date.now());
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Gagal memindai jaringan Wi-Fi.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runScan().catch(() => {});
  }, []);

  const audit: ScanAudit = useMemo(() => auditScan(networks), [networks]);

  const rows: AuditedRow[] = useMemo(
    () => audit.networks.map((a) => ({ ...a, key: rowKey(a.network) })),
    [audit],
  );

  const filtered = useMemo(() => {
    let list = rows.filter((a) => {
      if (filter === 'weak') return a.score < 55;
      if (filter === 'open') return a.caps.open || a.caps.wep;
      if (filter === 'wps') return a.caps.wps;
      return true;
    });
    list = [...list].sort((a, b) => {
      if (sortBy === 'signal') return (b.network.rssi ?? -127) - (a.network.rssi ?? -127);
      if (sortBy === 'ssid') return (a.network.ssid || '~').localeCompare(b.network.ssid || '~');
      return (a.score - b.score) || ((b.network.rssi ?? -127) - (a.network.rssi ?? -127));
    });
    return list;
  }, [rows, filter, sortBy]);

  useEffect(() => {
    if (!filtered.length) {
      if (selectedKey) setSelectedKey('');
      return;
    }
    if (!filtered.some((r) => r.key === selectedKey)) {
      setSelectedKey(filtered[0].key);
    }
  }, [filtered, selectedKey]);

  const selected = useMemo(
    () => filtered.find((r) => r.key === selectedKey) || filtered[0] || null,
    [filtered, selectedKey],
  );

  const copyReport = async () => {
    const payload = {
      generatedAt: new Date(audit.generatedAt).toISOString(),
      total: audit.total,
      averageScore: audit.averageScore,
      counts: audit.counts,
      networks: rows.map((r) => ({
        ssid: r.network.ssid,
        bssid: r.network.bssid,
        vendor: r.vendor,
        band: r.band,
        channel: r.channel,
        security: r.network.security,
        profile: defaultSecurityProfile(r),
        rssi: r.network.rssi,
        score: r.score,
        grade: r.grade,
        findings: r.findings.map((f) => ({ severity: f.severity, title: f.title, recommendation: f.recommendation })),
      })),
      evilTwins: audit.evilTwins.map((t) => ({ ssid: t.ssid, verdict: t.verdict, reason: t.reason, bssids: t.bssids.map((b) => b.bssid) })),
      recommendations: audit.recommendations,
    };
    const text = JSON.stringify(payload, null, 2);
    try {
      await navigator.clipboard.writeText(text);
      showToast('Laporan audit Wi-Fi disalin ke clipboard.', 'success');
    } catch {
      await shareText(text);
    }
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <SectionCard
        title="Postur Keamanan Wi-Fi Sekitar"
        icon={<Radar size={16} color="var(--accent)" />}
        right={
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              className="btn-ghost"
              onClick={copyReport}
              disabled={!rows.length}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 10px', fontSize: 12 }}
            >
              <Copy size={14} /> Copy Laporan
            </button>
            <button
              className="btn-ghost"
              onClick={() => { runScan().catch(() => {}); }}
              disabled={loading}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 10px', fontSize: 12 }}
            >
              <RefreshCw size={14} className={loading ? 'spin' : ''} /> {loading ? 'Memindai...' : 'Scan Ulang'}
            </button>
          </div>
        }
      >
        {!locationGranted && (
          <div
            style={{
              marginBottom: 12,
              padding: 12,
              borderRadius: 14,
              background: 'var(--warn-bg)',
              border: '1px solid var(--warn-border)',
              color: 'var(--warn-text)',
              fontSize: 12.5,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <span>Izin lokasi diperlukan Android untuk membaca daftar Wi-Fi di sekitar.</span>
            <button
              className="btn-primary"
              style={{ padding: '7px 12px', fontSize: 12 }}
              onClick={() => { requestLocationPermission(); showToast('Berikan izin lokasi, lalu tekan Scan Ulang.', 'info'); }}
            >
              Minta Izin Lokasi
            </button>
          </div>
        )}
        {error && <div style={{ color: 'var(--bad)', fontSize: 13, marginBottom: 10 }}>{error}</div>}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(132px, 1fr))', gap: 10 }}>
          <Metric label="Total AP" value={audit.total} sub={updatedAt ? `Scan ${new Date(updatedAt).toLocaleTimeString('id-ID')}` : 'Belum scan'} />
          <Metric
            label="Rata-rata Skor"
            value={audit.total ? audit.averageScore : '-'}
            sub={audit.total ? (audit.averageScore >= 75 ? 'Baik' : audit.averageScore >= 55 ? 'Cukup' : 'Rentan') : '-'}
            tone={audit.total ? (audit.averageScore >= 75 ? 'var(--good)' : audit.averageScore >= 55 ? 'var(--warn)' : 'var(--bad)') : undefined}
          />
          <Metric label="AP Rentan" value={audit.counts.weak} sub="Skor < 55" tone={audit.counts.weak ? 'var(--bad)' : 'var(--good)'} />
          <Metric label="Terbuka / WEP" value={audit.counts.open + audit.counts.wep} sub={`${audit.counts.open} terbuka · ${audit.counts.wep} WEP`} tone={audit.counts.open + audit.counts.wep ? 'var(--bad)' : 'var(--good)'} />
          <Metric label="WPS Aktif" value={audit.counts.wps} sub="Rentan brute-force PIN" tone={audit.counts.wps ? 'var(--warn)' : 'var(--good)'} />
          <Metric label="SSID Ganda" value={audit.evilTwins.length} sub="Cek evil twin" tone={audit.evilTwins.length ? 'var(--warn)' : 'var(--good)'} />
        </div>

        <InfoNote>
          Audit ini hanya membaca hasil scan (SSID, BSSID, capability keamanan) dan bersifat defensif — tidak mengirim paket deauth,
          tidak membuat access point palsu, dan tidak menangkap data. Capability string berasal dari laporan AP; verifikasi konfigurasi
          router Anda untuk kepastian penuh.
        </InfoNote>
      </SectionCard>

      {audit.evilTwins.length > 0 && (
        <SectionCard title="Deteksi SSID Ganda / Indikasi Evil Twin" icon={<AlertTriangle size={16} color="var(--warn)" />}>
          <div style={{ display: 'grid', gap: 10 }}>
            {audit.evilTwins.map((twin, idx) => (
              <div
                key={`${twin.ssid}-${idx}`}
                className="card-soft"
                style={{
                  padding: 12,
                  borderColor: twin.verdict === 'high' ? 'var(--bad)' : 'var(--warn-border)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 13.5 }}>{twin.ssid}</strong>
                  <Chip tone={twin.verdict === 'high' ? 'var(--bad)' : 'var(--warn)'}>
                    {twin.verdict === 'high' ? 'Kemungkinan Evil Twin' : 'Perlu Verifikasi'}
                  </Chip>
                </div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 6, lineHeight: 1.6 }}>{twin.reason}</div>
                <div style={{ display: 'grid', gap: 6, marginTop: 10 }}>
                  {twin.bssids.map((b) => (
                    <div
                      key={b.bssid}
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: 6,
                        alignItems: 'center',
                        fontSize: 11.5,
                        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                        color: 'var(--muted)',
                      }}
                    >
                      <span style={{ color: 'var(--text)' }}>{b.bssid}</span>
                      <Chip>{b.caps.open ? 'Terbuka' : b.caps.wep ? 'WEP' : b.caps.wpa3 ? 'WPA3' : b.caps.wpa2 ? 'WPA2' : b.caps.wpa ? 'WPA' : 'Unknown'}</Chip>
                      {b.caps.wps && <Chip tone="var(--warn)">WPS</Chip>}
                      <span>{b.vendor || 'Vendor tidak diketahui'}</span>
                      <span style={{ color: dbmLevel(b.rssi).color }}>{b.rssi} dBm</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <InfoNote>
            SSID yang sama dapat berasal dari mesh/extender yang sah. Waspadai bila ada BSSID dengan keamanan terbuka/lemah memakai nama
            yang sama dengan jaringan Anda, terutama saat diminta login ulang atau memasukkan kata sandi.
          </InfoNote>
        </SectionCard>
      )}

      <SectionCard title="Daftar Audit per Access Point" icon={<ShieldAlert size={16} color="var(--accent)" />}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
          {([
            ['all', `Semua (${rows.length})`],
            ['weak', `Rentan (${audit.counts.weak})`],
            ['open', `Terbuka/WEP (${audit.counts.open + audit.counts.wep})`],
            ['wps', `WPS (${audit.counts.wps})`],
          ] as [FilterKey, string][]).map(([id, label]) => (
            <button key={id} className={`pill-tab ${filter === id ? 'active' : ''}`} onClick={() => setFilter(id)}>
              {label}
            </button>
          ))}
          <span style={{ flex: 1 }} />
          <select
            className="input"
            aria-label="Urutkan audit"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            style={{ width: 'auto', padding: '6px 10px', fontSize: 12 }}
          >
            <option value="risk">Urut: Paling Berisiko</option>
            <option value="signal">Urut: Sinyal Terkuat</option>
            <option value="ssid">Urut: Nama SSID</option>
          </select>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<WifiOff size={20} />}
            text={loading ? 'Memindai jaringan Wi-Fi di sekitar...' : 'Tidak ada AP yang cocok dengan filter. Tekan Scan Ulang atau ubah filter.'}
          />
        ) : (
          <div style={{ display: 'grid', gap: 12 }}>
            <div style={{ display: 'grid', gap: 8 }}>
              {filtered.map((a) => {
                const active = selected?.key === a.key;
                const worst = a.findings.filter((f) => f.severity !== 'good');
                return (
                  <button
                    key={a.key}
                    onClick={() => setSelectedKey(a.key)}
                    style={{
                      textAlign: 'left',
                      padding: 12,
                      borderRadius: 14,
                      border: `1px solid ${active ? 'color-mix(in srgb, var(--accent) 45%, transparent)' : 'var(--border-subtle)'}`,
                      background: active ? 'color-mix(in srgb, var(--accent) 8%, transparent)' : 'rgba(255,255,255,0.02)',
                      cursor: 'pointer',
                      color: 'var(--text)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span
                        style={{
                          minWidth: 34,
                          textAlign: 'center',
                          padding: '3px 7px',
                          borderRadius: 9,
                          fontWeight: 900,
                          fontSize: 13,
                          color: gradeColor(a.grade),
                          border: `1px solid color-mix(in srgb, ${gradeColor(a.grade)} 45%, transparent)`,
                          background: `color-mix(in srgb, ${gradeColor(a.grade)} 12%, transparent)`,
                        }}
                      >
                        {a.grade}
                      </span>
                      <strong style={{ fontSize: 14 }}>{a.network.ssid || '(SSID tersembunyi)'}</strong>
                      <Chip tone={gradeColor(a.grade)}>Skor {a.score}</Chip>
                      <Chip>{bandLabel(a.network.frequency)} · CH {a.channel || '-'}</Chip>
                      <Chip tone={a.caps.open ? 'var(--bad)' : a.caps.wpa3 ? 'var(--good)' : a.caps.wpa2 ? '#84cc16' : 'var(--warn)'}>
                        {defaultSecurityProfile(a)}
                      </Chip>
                      {a.caps.wps && <Chip tone="var(--bad)">WPS</Chip>}
                      {a.caps.enterprise && <Chip>802.1X</Chip>}
                      <span style={{ marginLeft: 'auto', fontSize: 11.5, color: dbmLevel(a.network.rssi).color, fontWeight: 700 }}>
                        {a.network.rssi} dBm
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 7, fontSize: 11, color: 'var(--muted)', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}>
                      <span>{a.network.bssid || '-'}</span>
                      <span>·</span>
                      <span>{a.vendor || 'Vendor tidak diketahui'}</span>
                      <span>·</span>
                      <span>{a.network.frequency} MHz</span>
                    </div>
                    {worst.length > 0 && (
                      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 8 }}>
                        {worst.slice(0, 4).map((f) => (
                          <Chip key={f.id} tone={severityColor(f.severity)}>{f.title}</Chip>
                        ))}
                        {worst.length > 4 && <Chip>+{worst.length - 4} temuan</Chip>}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {selected && (
              <div className="card-soft" style={{ padding: 14, display: 'grid', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <ShieldCheck size={16} color={gradeColor(selected.grade)} />
                  <strong style={{ fontSize: 14 }}>{selected.network.ssid || '(SSID tersembunyi)'}</strong>
                  <Chip tone={gradeColor(selected.grade)}>Grade {selected.grade} · {selected.score}/100</Chip>
                  <Chip>{defaultSecurityProfile(selected)}</Chip>
                </div>
                <div style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 11.5, color: 'var(--muted)', wordBreak: 'break-word' }}>
                  BSSID {selected.network.bssid || '-'} · {selected.vendor || 'Vendor tidak diketahui'}
                  {selected.caps.raw ? ` · caps ${selected.caps.raw}` : ''}
                </div>
                <div style={{ display: 'grid', gap: 8 }}>
                  {selected.findings.map((f) => (
                    <div
                      key={f.id}
                      style={{
                        padding: 10,
                        borderRadius: 12,
                        border: `1px solid color-mix(in srgb, ${severityColor(f.severity)} 30%, transparent)`,
                        background: `color-mix(in srgb, ${severityColor(f.severity)} 7%, transparent)`,
                      }}
                    >
                      <div style={{ display: 'flex', gap: 7, alignItems: 'center', flexWrap: 'wrap' }}>
                        <Chip tone={severityColor(f.severity)}>{severityLabel(f.severity)}</Chip>
                        <strong style={{ fontSize: 12.5 }}>{f.title}</strong>
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 5, lineHeight: 1.6 }}>{f.detail}</div>
                      {f.recommendation && (
                        <div style={{ fontSize: 12, color: 'var(--text)', marginTop: 5, lineHeight: 1.55 }}>
                          <strong style={{ color: 'var(--accent)' }}>Saran:</strong> {f.recommendation}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </SectionCard>

      {audit.recommendations.length > 0 && (
        <SectionCard title="Ringkasan Rekomendasi" icon={<Wifi size={16} color="var(--accent)" />}>
          <div style={{ display: 'grid', gap: 8 }}>
            {audit.recommendations.map((rec, i) => (
              <div key={i} style={{ display: 'flex', gap: 9, fontSize: 12.5, color: 'var(--muted)', lineHeight: 1.6 }}>
                <span style={{ color: 'var(--accent)', fontWeight: 800 }}>{i + 1}.</span>
                <span>{rec}</span>
              </div>
            ))}
          </div>
        </SectionCard>
      )}
    </div>
  );
}
