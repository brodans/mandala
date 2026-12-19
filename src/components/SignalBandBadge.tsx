import { Radio } from 'lucide-react';
import type { SignalInfo } from '../types';
import { findBandByName, lookupBandByArfcn } from '../data/lteBands';
import { lookupCarrier } from '../data/carriers';
import { Chip, Row, SectionCard } from './ui';

export default function SignalBandBadge({ signal }: { signal: SignalInfo }) {
  const band = (signal.sim1Arfcn >= 0 ? lookupBandByArfcn(signal.sim1Arfcn) : null) || findBandByName(signal.sim1Band);
  const carrier = lookupCarrier(signal.sim1Mcc, signal.sim1Mnc);

  if (!band && !carrier) return null;

  return (
    <SectionCard
      title="Decoder Band & Operator Aktif"
      icon={<Radio size={16} color="var(--accent)" />}
      right={band && <Chip tone="var(--accent)">{band.gen} · {band.band}</Chip>}
    >
      {band && (
        <div style={{ marginBottom: carrier ? 12 : 0 }}>
          <Row label="Band 3GPP" value={`${band.band} — ${band.name} (${band.duplex})`} />
          <Row label="Downlink" value={`${band.downlinkMhz} MHz`} mono />
          <Row label="Uplink" value={band.uplinkMhz === '-' ? 'SDL (Downlink only)' : `${band.uplinkMhz} MHz`} mono />
          <Row label="Opsi Bandwidth" value={band.bandwidths.map((b) => `${b} MHz`).join(', ')} />
          <div style={{ marginTop: 8, fontSize: 12, color: 'var(--muted)', lineHeight: 1.6 }}>{band.notes}</div>
        </div>
      )}

      {carrier && (
        <div className="card-soft" style={{ padding: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <div style={{ fontWeight: 800, fontSize: 13.5, color: 'var(--text)' }}>{carrier.brand}</div>
            <Chip tone="var(--good)">MCC {carrier.mcc}-{carrier.mnc}</Chip>
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{carrier.operator} · {carrier.country}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
            <Chip>APN: {carrier.apn}</Chip>
            {carrier.volte && <Chip tone="var(--good)">VoLTE</Chip>}
            {carrier.lteBands.map((b) => <Chip key={b}>{b}</Chip>)}
            {carrier.nrBands?.map((b) => <Chip key={b} tone="var(--accent2)">{b}</Chip>)}
          </div>
        </div>
      )}
    </SectionCard>
  );
}
