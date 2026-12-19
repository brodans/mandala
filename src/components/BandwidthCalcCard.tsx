import { useMemo, useState } from 'react';
import { Calculator } from 'lucide-react';
import { STREAMING_PROFILES, calculateMss, calculateTransferTime, convertSpeedFromMbps } from '../lib/bandwidth';
import { Metric, Row, SectionCard } from './ui';

export default function BandwidthCalcCard() {
  const [size, setSize] = useState(10);
  const [unit, setUnit] = useState<'MB' | 'GB' | 'TB'>('GB');
  const [speed, setSpeed] = useState(50);
  const [overhead, setOverhead] = useState(8);
  const [mtu, setMtu] = useState(1500);
  const [vpnOverhead, setVpnOverhead] = useState(0);

  const transfer = useMemo(() => calculateTransferTime(size, unit, speed, overhead), [size, unit, speed, overhead]);
  const units = useMemo(() => convertSpeedFromMbps(speed), [speed]);
  const mssV4 = useMemo(() => calculateMss(mtu, false, vpnOverhead), [mtu, vpnOverhead]);
  const mssV6 = useMemo(() => calculateMss(mtu, true, vpnOverhead), [mtu, vpnOverhead]);

  return (
    <SectionCard title="Kalkulator Bandwidth, Waktu Transfer & MTU" icon={<Calculator size={16} color="var(--accent)" />}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10, marginBottom: 12 }}>
        <label style={{ display: 'grid', gap: 5 }}>
          <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--muted)' }}>Ukuran File</span>
          <input className="input" type="number" min={0.1} value={size} onChange={(e) => setSize(Number(e.target.value || 1))} />
        </label>
        <label style={{ display: 'grid', gap: 5 }}>
          <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--muted)' }}>Satuan</span>
          <select className="input" value={unit} onChange={(e) => setUnit(e.target.value as 'MB' | 'GB' | 'TB')}>
            <option value="MB">MB</option>
            <option value="GB">GB</option>
            <option value="TB">TB</option>
          </select>
        </label>
        <label style={{ display: 'grid', gap: 5 }}>
          <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--muted)' }}>Kecepatan (Mbps)</span>
          <input className="input" type="number" min={0.1} value={speed} onChange={(e) => setSpeed(Number(e.target.value || 1))} />
        </label>
        <label style={{ display: 'grid', gap: 5 }}>
          <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--muted)' }}>Overhead (%)</span>
          <input className="input" type="number" min={0} max={50} value={overhead} onChange={(e) => setOverhead(Number(e.target.value || 0))} />
        </label>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10, marginBottom: 14 }}>
        <Metric label="Estimasi Waktu" value={<span style={{ fontSize: 18 }}>{transfer.formatted}</span>} sub={`Efektif ${transfer.effectiveMbps} Mbps`} tone="var(--accent)" />
        <Metric label="MB / detik" value={`${units.mbPerSec.toFixed(2)}`} sub="Throughput biner" tone="var(--good)" />
        <Metric label="KB / detik" value={`${Math.round(units.kbPerSec).toLocaleString('id-ID')}`} sub="Laju paket" />
      </div>

      <div className="card-soft" style={{ padding: 12, marginBottom: 12 }}>
        <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 8 }}>Kalkulator MTU / MSS</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, marginBottom: 8 }}>
          <label style={{ display: 'grid', gap: 4 }}>
            <span style={{ fontSize: 11, color: 'var(--muted)' }}>MTU (byte)</span>
            <input className="input" type="number" min={576} max={9000} value={mtu} onChange={(e) => setMtu(Number(e.target.value || 1500))} />
          </label>
          <label style={{ display: 'grid', gap: 4 }}>
            <span style={{ fontSize: 11, color: 'var(--muted)' }}>Overhead VPN (byte)</span>
            <input className="input" type="number" min={0} max={200} value={vpnOverhead} onChange={(e) => setVpnOverhead(Number(e.target.value || 0))} />
          </label>
        </div>
        <Row label="MSS IPv4" value={`${mssV4.mss} B (efisiensi ${mssV4.payloadEfficiencyPct}%)`} mono />
        <Row label="MSS IPv6" value={`${mssV6.mss} B (efisiensi ${mssV6.payloadEfficiencyPct}%)`} mono />
      </div>

      <div className="card-soft" style={{ padding: 12 }}>
        <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 8 }}>Referensi Konsumsi Kuota Streaming</div>
        <div style={{ display: 'grid', gap: 4, maxHeight: 220, overflow: 'auto' }}>
          {STREAMING_PROFILES.map((p) => (
            <div key={p.name} className="row-divider">
              <div>
                <div style={{ fontSize: 12.5, fontWeight: 700 }}>{p.name}</div>
                <div style={{ fontSize: 11, color: 'var(--muted2)' }}>{p.recommendedConn}</div>
              </div>
              <div style={{ textAlign: 'right', fontFamily: 'ui-monospace, monospace', fontSize: 11.5 }}>
                <div style={{ fontWeight: 800, color: 'var(--accent)' }}>{p.bitrateMbps} Mbps</div>
                <div style={{ color: 'var(--muted)' }}>~{p.gbPerHour} GB/jam</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </SectionCard>
  );
}
