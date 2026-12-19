import { useMemo, useState } from 'react';
import { RadioTower } from 'lucide-react';
import { asuToDbmLte, calculateLinkBudget, dbmToAsuLte, dbmToDbuV, dbmToMw, evaluateSnr, formatMw, fresnelRadiusMeters, decodeLteEci, shannonCapacityMbps } from '../lib/rfCalc';
import { calculateEarfcnDownlinkMhz, calculateNrArfcnMhz } from '../data/lteBands';
import { Chip, Metric, Row, SectionCard } from './ui';

export default function RfCalculatorCard() {
  const [sub, setSub] = useState<'power' | 'link' | 'cell' | 'snr'>('power');
  const [dbm, setDbm] = useState(-85);
  const [asu, setAsu] = useState(55);

  const [txPower, setTxPower] = useState(20);
  const [txGain, setTxGain] = useState(12);
  const [rxGain, setRxGain] = useState(12);
  const [cableLoss, setCableLoss] = useState(2);
  const [distanceKm, setDistanceKm] = useState(3.5);
  const [freqMhz, setFreqMhz] = useState(1800);
  const [rxSens, setRxSens] = useState(-90);

  const [eci, setEci] = useState(12345678);
  const [earfcn, setEarfcn] = useState(1850);
  const [nrArfcn, setNrArfcn] = useState(465000);

  const [bwMhz, setBwMhz] = useState(20);
  const [sinrDb, setSinrDb] = useState(18);

  const mw = useMemo(() => formatMw(dbmToMw(dbm)), [dbm]);
  const dbuv50 = useMemo(() => dbmToDbuV(dbm, 50).toFixed(2), [dbm]);
  const link = useMemo(
    () => calculateLinkBudget({ txPowerDbm: txPower, txGainDbi: txGain, rxGainDbi: rxGain, cableLossDb: cableLoss, distanceKm, freqMhz, rxSensitivityDbm: rxSens }),
    [txPower, txGain, rxGain, cableLoss, distanceKm, freqMhz, rxSens]
  );
  const fresnel = useMemo(() => fresnelRadiusMeters(distanceKm, freqMhz / 1000, 1).toFixed(2), [distanceKm, freqMhz]);
  const eciInfo = useMemo(() => decodeLteEci(eci), [eci]);
  const earfcnInfo = useMemo(() => calculateEarfcnDownlinkMhz(earfcn), [earfcn]);
  const nrMhz = useMemo(() => calculateNrArfcnMhz(nrArfcn), [nrArfcn]);
  const shannon = useMemo(() => shannonCapacityMbps(bwMhz, sinrDb), [bwMhz, sinrDb]);
  const snrEval = useMemo(() => evaluateSnr(sinrDb), [sinrDb]);

  return (
    <SectionCard title="Kalkulator RF & Telekomunikasi" icon={<RadioTower size={16} color="var(--accent)" />}>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
        {[
          { id: 'power', label: 'dBm / mW / ASU' },
          { id: 'link', label: 'FSPL & Link Budget' },
          { id: 'cell', label: 'ECI / EARFCN' },
          { id: 'snr', label: 'Kapasitas Shannon' },
        ].map((t) => (
          <button key={t.id} onClick={() => setSub(t.id as typeof sub)} className={`pill-tab ${sub === t.id ? 'active' : ''}`}>
            {t.label}
          </button>
        ))}
      </div>

      {sub === 'power' && (
        <div style={{ display: 'grid', gap: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
            <label style={{ display: 'grid', gap: 5 }}>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--muted)' }}>Nilai dBm</span>
              <input className="input" type="number" value={dbm} onChange={(e) => { const v = Number(e.target.value || 0); setDbm(v); setAsu(dbmToAsuLte(v)); }} />
            </label>
            <label style={{ display: 'grid', gap: 5 }}>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--muted)' }}>Nilai ASU (LTE)</span>
              <input className="input" type="number" min={0} max={97} value={asu} onChange={(e) => { const v = Number(e.target.value || 0); setAsu(v); setDbm(asuToDbmLte(v)); }} />
            </label>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10 }}>
            <Metric label="Daya (mW)" value={<span style={{ fontSize: 16 }}>{mw}</span>} sub="Linear power" tone="var(--accent)" />
            <Metric label="dBµV (50 Ω)" value={`${dbuv50}`} sub="Tegangan RF" />
            <Metric label="ASU (LTE)" value={`${dbmToAsuLte(dbm)}`} sub="RSRP + 140" tone="var(--good)" />
          </div>
        </div>
      )}

      {sub === 'link' && (
        <div style={{ display: 'grid', gap: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 8 }}>
            <label style={{ display: 'grid', gap: 4 }}><span style={{ fontSize: 10.5, color: 'var(--muted)' }}>TX Power (dBm)</span><input className="input" type="number" value={txPower} onChange={(e) => setTxPower(Number(e.target.value))} /></label>
            <label style={{ display: 'grid', gap: 4 }}><span style={{ fontSize: 10.5, color: 'var(--muted)' }}>TX Gain (dBi)</span><input className="input" type="number" value={txGain} onChange={(e) => setTxGain(Number(e.target.value))} /></label>
            <label style={{ display: 'grid', gap: 4 }}><span style={{ fontSize: 10.5, color: 'var(--muted)' }}>RX Gain (dBi)</span><input className="input" type="number" value={rxGain} onChange={(e) => setRxGain(Number(e.target.value))} /></label>
            <label style={{ display: 'grid', gap: 4 }}><span style={{ fontSize: 10.5, color: 'var(--muted)' }}>Loss (dB)</span><input className="input" type="number" value={cableLoss} onChange={(e) => setCableLoss(Number(e.target.value))} /></label>
            <label style={{ display: 'grid', gap: 4 }}><span style={{ fontSize: 10.5, color: 'var(--muted)' }}>Jarak (km)</span><input className="input" type="number" step="0.1" value={distanceKm} onChange={(e) => setDistanceKm(Number(e.target.value))} /></label>
            <label style={{ display: 'grid', gap: 4 }}><span style={{ fontSize: 10.5, color: 'var(--muted)' }}>Freq (MHz)</span><input className="input" type="number" value={freqMhz} onChange={(e) => setFreqMhz(Number(e.target.value))} /></label>
            <label style={{ display: 'grid', gap: 4 }}><span style={{ fontSize: 10.5, color: 'var(--muted)' }}>RX Sens (dBm)</span><input className="input" type="number" value={rxSens} onChange={(e) => setRxSens(Number(e.target.value))} /></label>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10 }}>
            <Metric label="FSPL" value={`${link.fspl} dB`} sub="Free-Space Loss" />
            <Metric label="RX Signal" value={`${link.receivedDbm} dBm`} sub={link.quality} tone={link.viable ? 'var(--good)' : 'var(--bad)'} />
            <Metric label="Fade Margin" value={`${link.fadeMarginDb} dB`} sub={link.viable ? 'Link layak' : 'Kurang kuat'} tone={link.viable ? 'var(--good)' : 'var(--warn)'} />
            <Metric label="Fresnel F1" value={`${fresnel} m`} sub="Radius tengah" />
          </div>
        </div>
      )}

      {sub === 'cell' && (
        <div style={{ display: 'grid', gap: 12 }}>
          <div className="card-soft" style={{ padding: 12 }}>
            <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 6 }}>Decoder LTE Cell Identity (ECI 28-bit → eNodeB &amp; Sector)</div>
            <input className="input" type="number" value={eci} onChange={(e) => setEci(Number(e.target.value || 0))} />
            {eciInfo && (
              <div style={{ marginTop: 8 }}>
                <Row label="eNodeB ID" value={eciInfo.enodebId} mono valueColor="var(--accent)" />
                <Row label="Sector / Cell ID" value={eciInfo.sectorId} mono />
                <Row label="Hex" value={eciInfo.hex} mono />
              </div>
            )}
          </div>

          <div className="card-soft" style={{ padding: 12 }}>
            <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 6 }}>Konversi EARFCN (4G) &amp; NR-ARFCN (5G)</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8 }}>
              <label style={{ display: 'grid', gap: 4 }}>
                <span style={{ fontSize: 11, color: 'var(--muted)' }}>EARFCN (LTE)</span>
                <input className="input" type="number" value={earfcn} onChange={(e) => setEarfcn(Number(e.target.value || 0))} />
                <span style={{ fontSize: 11.5, color: 'var(--accent)', fontWeight: 700 }}>
                  {earfcnInfo ? `${earfcnInfo.band.band} (${earfcnInfo.freqMhz} MHz)` : 'Di luar rentang LTE'}
                </span>
              </label>
              <label style={{ display: 'grid', gap: 4 }}>
                <span style={{ fontSize: 11, color: 'var(--muted)' }}>NR-ARFCN (5G)</span>
                <input className="input" type="number" value={nrArfcn} onChange={(e) => setNrArfcn(Number(e.target.value || 0))} />
                <span style={{ fontSize: 11.5, color: 'var(--accent2)', fontWeight: 700 }}>
                  {nrMhz != null ? `${nrMhz} MHz` : 'Di luar rentang NR'}
                </span>
              </label>
            </div>
          </div>
        </div>
      )}

      {sub === 'snr' && (
        <div style={{ display: 'grid', gap: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
            <label style={{ display: 'grid', gap: 5 }}>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--muted)' }}>Bandwidth (MHz)</span>
              <input className="input" type="number" min={1} max={400} value={bwMhz} onChange={(e) => setBwMhz(Number(e.target.value || 1))} />
            </label>
            <label style={{ display: 'grid', gap: 5 }}>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--muted)' }}>SINR / SNR (dB)</span>
              <input className="input" type="number" min={-20} max={50} value={sinrDb} onChange={(e) => setSinrDb(Number(e.target.value || 0))} />
            </label>
          </div>
          <div className="signal-hero-card" style={{ padding: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--muted)' }}>KAPASITAS TEORETIS MAKS (SISO)</div>
              <div style={{ fontSize: 28, fontWeight: 900, color: 'var(--text)' }}>{shannon} Mbps</div>
              <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 3 }}>{snrEval.desc}</div>
            </div>
            <Chip tone={snrEval.color}>{snrEval.label}</Chip>
          </div>
        </div>
      )}
    </SectionCard>
  );
}
