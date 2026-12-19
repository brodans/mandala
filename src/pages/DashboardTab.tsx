import { useState } from 'react';
import { CellTowerIcon } from './_CellIcon';
import { Info, Radio, Shield, Signal, Wifi, Gauge, Zap } from 'lucide-react';
import type { SignalInfo, TabId } from '../types';
import { dbmToPercent } from '../lib/format';
import { SectionCard, Row, Chip, EmptyState, PageHeader } from '../components/ui';
import WifiAnalyzerCard from '../components/WifiAnalyzerCard';
import WifiPostureAudit from '../components/WifiPostureAudit';
import HandshakeAnalyzerCard from '../components/HandshakeAnalyzerCard';
import WifiRecoveryCard from '../components/WifiRecoveryCard';
import WifiWidgetCard from '../components/WifiWidgetCard';
import SignalStatsBanner from '../components/SignalStatsBanner';
import SignalBandBadge from '../components/SignalBandBadge';
import * as bridge from '../lib/bridge';

interface Props {
  signal: SignalInfo;
  onNavigate?: (tab: TabId) => void;
  onInfoClick?: (section?: number) => void;
}

function SignalArcGauge({ dbm, asu, quality, label }: { dbm: number; asu: number; quality: number; label: string }) {
  const r = 86;
  const cx = 110;
  const cy = 110;
  const startAngle = 135;
  const totalSweep = 270;
  const clamped = Math.max(0, Math.min(100, quality));
  const sweep = Math.max(1, (clamped / 100) * totalSweep);

  const polar = (angleDeg: number) => {
    const rad = (angleDeg * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  };
  const arcPath = (a0: number, sw: number) => {
    const p0 = polar(a0);
    const p1 = polar(a0 + sw);
    const large = sw > 180 ? 1 : 0;
    return `M ${p0.x} ${p0.y} A ${r} ${r} 0 ${large} 1 ${p1.x} ${p1.y}`;
  };

  const strokeColor = clamped > 75 ? 'var(--good)' : clamped > 45 ? 'var(--warn)' : 'var(--bad)';

  return (
    <div style={{ textAlign: 'center', margin: '10px 0 6px' }}>
      <div style={{ position: 'relative', width: 220, height: 210, margin: '0 auto' }}>
        <svg viewBox="0 0 220 220" style={{ width: '100%', height: '100%' }}>
          <path
            d={arcPath(startAngle, totalSweep)}
            fill="none"
            stroke="color-mix(in srgb, var(--surface-variant) 75%, transparent)"
            strokeWidth="15"
            strokeLinecap="round"
          />
          <path
            d={arcPath(startAngle, sweep)}
            fill="none"
            stroke={strokeColor}
            strokeWidth="15"
            strokeLinecap="round"
            style={{ transition: 'd 0.5s ease, stroke 0.3s ease' }}
          />
        </svg>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            paddingTop: 12,
          }}
        >
          <div style={{ fontSize: 42, fontWeight: 900, lineHeight: 1, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', color: 'var(--text)' }}>
            {dbm}
          </div>
          <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--muted)', marginTop: 4 }}>dBm</div>
          <div style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--accent)', marginTop: 6 }}>ASU: {asu}</div>
        </div>
      </div>
      <div style={{ fontSize: 15, fontWeight: 800, color: strokeColor }}>{label}</div>
    </div>
  );
}

function DualSignalHistoryChart({ cell, wifi }: { cell: number[]; wifi: number[] }) {
  const w = 480;
  const h = 130;
  const padX = 12;
  const padY = 14;
  const minDbm = -125;
  const maxDbm = -30;

  const toPoints = (arr: number[]) => {
    if (!arr || arr.length < 2) return '';
    return arr
      .map((val, i) => {
        const clamped = Math.max(minDbm, Math.min(maxDbm, val));
        const x = padX + (i / (arr.length - 1)) * (w - padX * 2);
        const y = padY + (1 - (clamped - minDbm) / (maxDbm - minDbm)) * (h - padY * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  return (
    <div className="card" style={{ padding: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
        <div style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--text)' }}>Riwayat Sinyal Real-Time (dBm)</div>
        <div style={{ display: 'flex', gap: 12, fontSize: 11, fontWeight: 700 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--accent)' }}>
            <span style={{ width: 10, height: 3, borderRadius: 2, background: 'var(--accent)' }} /> Seluler
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--warn)' }}>
            <span style={{ width: 10, height: 3, borderRadius: 2, background: 'var(--warn)' }} /> Wi-Fi
          </span>
        </div>
      </div>

      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 140, display: 'block' }}>
        {[-50, -70, -90, -110].map((v) => {
          const y = padY + (1 - (v - minDbm) / (maxDbm - minDbm)) * (h - padY * 2);
          return (
            <g key={v}>
              <line x1={padX} y1={y} x2={w - padX} y2={y} stroke="var(--surface-variant)" strokeWidth="1" strokeDasharray="4 4" opacity="0.6" />
              <text x={padX + 2} y={y - 3} fontSize="9" fill="var(--muted2)" fontFamily="ui-monospace, monospace">{v}</text>
            </g>
          );
        })}
        {cell.length >= 2 && (
          <polyline fill="none" stroke="var(--accent)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" points={toPoints(cell)} />
        )}
        {wifi.length >= 2 && (
          <polyline fill="none" stroke="var(--warn)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" points={toPoints(wifi)} />
        )}
      </svg>
    </div>
  );
}

function SimInfoCard({ title, carrier, dbm, net, band, freq, cid, pci, enb, lac, mcc, mnc, arfcn }: {
  title: string; carrier: string; dbm: number; net: string; band: string; freq: string;
  cid: number; pci: number; enb: number; lac: number; mcc: string; mnc: string; arfcn: number;
}) {
  const active = cid !== -1;
  return (
    <div className="card" style={{ padding: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <div>
          <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--muted)', letterSpacing: 0.6, textTransform: 'uppercase' }}>{title}</div>
          <div style={{ fontSize: 17, fontWeight: 900, color: 'var(--text)', marginTop: 2 }}>{carrier}</div>
        </div>
        <Chip tone={active ? 'var(--good)' : 'var(--muted)'}>{active ? net : 'TIDAK AKTIF'}</Chip>
      </div>
      <Row label="Kekuatan Sinyal" value={`${dbm} dBm`} mono valueColor={dbm > -80 ? 'var(--good)' : dbm > -100 ? 'var(--warn)' : 'var(--bad)'} />
      <Row label="Band Frekuensi" value={band} />
      <Row label="Rentang Frekuensi" value={freq} />
      <Row label="Cell ID (CID)" value={cid !== -1 ? cid : '-'} mono />
      <Row label="eNodeB / gNB ID" value={enb !== -1 ? enb : '-'} mono />
      <Row label="PCI" value={pci !== -1 ? pci : '-'} mono />
      <Row label="LAC / TAC" value={lac !== -1 ? lac : '-'} mono />
      <Row label="MCC / MNC" value={`${mcc} / ${mnc}`} mono />
      <Row label="ARFCN / EARFCN" value={arfcn !== -1 ? arfcn : '-'} mono />
    </div>
  );
}

export default function DashboardTab({ signal: s, onNavigate, onInfoClick }: Props) {
  const [section, setSection] = useState<'main' | 'wifi' | 'dualsim' | 'towers' | 'analyzer'>('main');
  const activeQuality = s.qualityPercent || dbmToPercent(s.isWifiConnected ? s.wifiDbm : s.dbm, s.isWifiConnected);

  const pills: { id: typeof section; label: string }[] = [
    { id: 'main', label: 'Sinyal Utama' },
    { id: 'wifi', label: 'Info Wi-Fi' },
    ...(s.isDualSim ? [{ id: 'dualsim' as const, label: 'Dual SIM Info' }] : []),
    { id: 'towers', label: 'Menara Seluler' },
    { id: 'analyzer', label: 'Wi‑Fi Analyzer & Audit' },
  ];

  return (
    <div className="fade-in" style={{ display: 'grid', gap: 16 }}>
      <PageHeader
        icon={<Signal size={20} />}
        title="Dashboard Sinyal"
        subtitle="Pantau sinyal seluler & Wi-Fi real-time, lalu akses cepat ke fitur penting Mandala Net."
        right={<Chip tone={s.dbm > -95 ? 'var(--good)' : 'var(--warn)'}>{s.networkType || 'N/A'}</Chip>}
      />
      {/* Kotlin-style horizontal pill navigation */}
      <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 2 }}>
        {pills.map((p) => (
          <button
            key={p.id}
            onClick={() => setSection(p.id)}
            className={`pill-tab ${section === p.id ? 'active' : ''}`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {section === 'main' && (
        <div className="fade-in" style={{ display: 'grid', gap: 16 }}>
          {bridge.isNativeAndroid() && (s.networkType === 'Butuh Izin' || s.networkType === 'Scanning...' || (s.carrierName || '').includes('Izin') || (s.wifiSsid || '').includes('Izin Lokasi')) && (
            <div className="card" style={{ padding: 14, borderColor: 'color-mix(in srgb, var(--warn) 35%, transparent)' }}>
              <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--text)', marginBottom: 6 }}>Izin dibutuhkan untuk membaca sinyal/Wi‑Fi</div>
              <div style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.6, marginBottom: 10 }}>
                Untuk nama Wi‑Fi (SSID), menara seluler, dan detail jaringan, aktifkan izin Lokasi + Telepon dan pastikan GPS/Lokasi perangkat aktif.
              </div>
              <div style={{ display:'flex', gap: 8, flexWrap:'wrap' }}>
                <button className="btn-primary" style={{ padding:'9px 12px' }} onClick={() => { try { bridge.requestLocationPermission(); bridge.requestPhonePermission(); } catch {} }}>Minta Izin</button>
                <button className="btn-ghost" style={{ padding:'9px 12px' }} onClick={() => { try { bridge.openLocationSettings(); } catch {} }}>Buka Pengaturan Lokasi</button>
                <button className="btn-ghost" style={{ padding:'9px 12px' }} onClick={() => { try { bridge.refreshSignal(); } catch {} }}>Refresh Sinyal</button>
              </div>
            </div>
          )}
          {/* Hero Signal Card matching Kotlin SignalCardBg */}
          <div className="signal-hero-card" style={{ padding: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--text)', opacity: 0.65, letterSpacing: 0.6 }}>
                  KEKUATAN SINYAL AKTIF
                </div>
                <div style={{ fontSize: 22, fontWeight: 900, color: 'var(--text)', marginTop: 2, wordBreak: 'break-word' }}>
                  {(s.carrierName || 'UNKNOWN').toUpperCase()}
                </div>
                <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--good)', marginTop: 4 }}>
                  Status: {s.dbm > -118 || s.isWifiConnected ? 'Terhubung' : 'Memindai...'}
                </div>
              </div>
              <div
                style={{
                  background: 'var(--text)',
                  color: 'var(--bg)',
                  fontWeight: 900,
                  fontSize: 12.5,
                  padding: '8px 14px',
                  borderRadius: 20,
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                }}
              >
                {s.networkType || 'N/A'}
              </div>
            </div>
          </div>

          {/* 270° Circular Arc Gauge */}
          <SignalArcGauge
            dbm={s.dbm}
            asu={s.asu}
            quality={activeQuality}
            label={s.levelDescription}
          />

          {/* Real-time Dual-line Signal History Graph */}
          <DualSignalHistoryChart cell={s.cellHistory} wifi={s.wifiHistory} />

          {/* Live Session Statistics & Band Decoder */}
          <SignalStatsBanner signal={s} />
          <SignalBandBadge signal={s} />

          {/* Quick Actions row */}
          {onNavigate && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
              <button className="card" onClick={() => onNavigate('force')} style={{ padding: 14, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                <Zap size={20} color="var(--accent)" />
                <span style={{ fontSize: 11.5, fontWeight: 800 }}>Force 4G/5G</span>
              </button>
              <button className="card" onClick={() => onNavigate('speed')} style={{ padding: 14, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                <Gauge size={20} color="var(--good)" />
                <span style={{ fontSize: 11.5, fontWeight: 800 }}>Speed Test</span>
              </button>
              <button className="card" onClick={() => onNavigate('firewall')} style={{ padding: 14, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                <Shield size={20} color="var(--warn)" />
                <span style={{ fontSize: 11.5, fontWeight: 800 }}>Firewall</span>
              </button>
            </div>
          )}

          {/* SIM 1 Summary on main tab */}
          <SimInfoCard
            title="SIM 1 (Utama)"
            carrier={s.sim1Carrier}
            dbm={s.sim1Dbm}
            net={s.sim1NetworkType}
            band={s.sim1Band}
            freq={s.sim1FreqRange}
            cid={s.sim1Cid}
            pci={s.sim1Pci}
            enb={s.sim1Enb}
            lac={s.sim1LacTac}
            mcc={s.sim1Mcc}
            mnc={s.sim1Mnc}
            arfcn={s.sim1Arfcn}
          />

          {/* Guide shortcut */}
          <SectionCard
            title="Panduan Kualitas Sinyal"
            icon={<Info size={16} color="var(--accent)" />}
            right={onInfoClick && <button className="btn-ghost" onClick={() => onInfoClick(0)} style={{ padding: '6px 10px', fontSize: 11.5 }}>Detail</button>}
          >
            <div style={{ display: 'grid', gap: 6, fontSize: 12.5 }}>
              {[
                ['> -80 dBm', 'Sangat Baik', 'var(--good)'],
                ['-80 s/d -95 dBm', 'Baik', '#84cc16'],
                ['-96 s/d -105 dBm', 'Sedang', 'var(--warn)'],
                ['-106 s/d -115 dBm', 'Buruk', '#f97316'],
                ['< -115 dBm', 'Sangat Buruk', 'var(--bad)'],
              ].map(([range, desc, c]) => (
                <div key={range} className="row-divider">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
                    <span style={{ width: 8, height: 8, borderRadius: '50%', background: c }} /> {desc}
                  </span>
                  <span style={{ fontFamily: 'ui-monospace, monospace', color: 'var(--muted)', fontSize: 12 }}>{range}</span>
                </div>
              ))}
            </div>
          </SectionCard>
        </div>
      )}

      {section === 'wifi' && (
        <div className="fade-in" style={{ display: 'grid', gap: 16 }}>
          <SectionCard
            title="Diagnostik Wi-Fi"
            icon={<Wifi size={16} color="var(--accent)" />}
            right={<Chip tone={s.isWifiConnected ? 'var(--good)' : 'var(--bad)'}>{s.isWifiConnected ? 'TERHUBUNG' : 'TERPUTUS'}</Chip>}
          >
            <Row label="SSID" value={s.wifiSsid} />
            <Row label="BSSID (MAC Router)" value={s.wifiBssid} mono />
            <Row label="RSSI (Kekuatan)" value={`${s.wifiDbm} dBm`} mono valueColor={s.wifiDbm > -65 ? 'var(--good)' : s.wifiDbm > -80 ? 'var(--warn)' : 'var(--bad)'} />
            <Row label="Link Speed" value={`${s.wifiLinkSpeed} Mbps`} mono />
            <Row label="Frekuensi" value={s.wifiFrequency ? `${s.wifiFrequency} MHz (${s.wifiFrequency > 5000 ? '5 GHz' : '2.4 GHz'})` : '-'} />
            <Row label="Channel" value={s.wifiChannel ? `CH ${s.wifiChannel}` : '-'} mono />
            <Row label="Alamat IP" value={s.wifiIp} mono />
            <Row label="Alamat MAC" value={s.wifiMac} mono />
          </SectionCard>
          <WifiRecoveryCard />
          <WifiAnalyzerCard />
          <WifiWidgetCard />
        </div>
      )}

      {section === 'dualsim' && (
        <div className="fade-in" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 290px), 1fr))', gap: 16 }}>
          <SimInfoCard
            title="SIM 1"
            carrier={s.sim1Carrier}
            dbm={s.sim1Dbm}
            net={s.sim1NetworkType}
            band={s.sim1Band}
            freq={s.sim1FreqRange}
            cid={s.sim1Cid}
            pci={s.sim1Pci}
            enb={s.sim1Enb}
            lac={s.sim1LacTac}
            mcc={s.sim1Mcc}
            mnc={s.sim1Mnc}
            arfcn={s.sim1Arfcn}
          />
          <SimInfoCard
            title="SIM 2"
            carrier={s.sim2Carrier}
            dbm={s.sim2Dbm}
            net={s.sim2NetworkType}
            band={s.sim2Band}
            freq={s.sim2FreqRange}
            cid={s.sim2Cid}
            pci={s.sim2Pci}
            enb={s.sim2Enb}
            lac={s.sim2LacTac}
            mcc={s.sim2Mcc}
            mnc={s.sim2Mnc}
            arfcn={s.sim2Arfcn}
          />
        </div>
      )}

      {section === 'towers' && (
        <div className="fade-in" style={{ display: 'grid', gap: 12 }}>
          <SectionCard title={`Menara Seluler Terdeteksi (${s.towers.length})`} icon={<Radio size={16} color="var(--accent)" />}>
            {s.towers.length === 0 ? (
              <EmptyState text="Belum ada data menara seluler terdeteksi. Pastikan izin Lokasi & Telepon aktif di Android." />
            ) : (
              <div style={{ display: 'grid', gap: 10 }}>
                {s.towers.map((t, idx) => {
                  const tone = t.dbm > -80 ? 'var(--good)' : t.dbm > -100 ? 'var(--warn)' : 'var(--bad)';
                  return (
                    <div
                      key={`${t.cid}-${idx}`}
                      className={t.isServing ? 'signal-hero-card' : 'card-soft'}
                      style={{ padding: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                        <div
                          style={{
                            width: 40,
                            height: 40,
                            borderRadius: 12,
                            background: t.isServing ? 'color-mix(in srgb, var(--good) 18%, transparent)' : 'var(--surface)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          <CellTowerIcon color={t.isServing ? 'var(--good)' : 'var(--muted)'} />
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <span style={{ fontWeight: 900, fontSize: 14 }}>{t.type}</span>
                            {t.isServing && (
                              <span style={{ fontSize: 9.5, fontWeight: 900, padding: '2px 7px', borderRadius: 6, background: 'var(--good)', color: 'var(--on-accent)' }}>
                                SERVING
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--muted)', fontFamily: 'ui-monospace, monospace', marginTop: 3 }}>
                            CID: {t.cid} · PCI: {t.pci}
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--muted2)', fontFamily: 'ui-monospace, monospace' }}>
                            LAC/TAC: {t.lacTac}
                          </div>
                        </div>
                      </div>
                      <div style={{ textAlign: 'right', flexShrink: 0 }}>
                        <div style={{ fontSize: 16, fontWeight: 900, fontFamily: 'ui-monospace, monospace', color: tone }}>
                          {t.dbm}
                        </div>
                        <div style={{ fontSize: 10, color: 'var(--muted)', fontWeight: 700 }}>dBm</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </SectionCard>
        </div>
      )}

      {section === 'analyzer' && (
        <div className="fade-in" style={{ display: 'grid', gap: 16 }}>
          <WifiAnalyzerCard />
          <WifiPostureAudit />
          <HandshakeAnalyzerCard />
          <WifiRecoveryCard />
        </div>
      )}
    </div>
  );
}
