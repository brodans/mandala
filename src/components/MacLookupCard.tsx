import { useMemo, useState } from 'react';
import { Copy, Fingerprint } from 'lucide-react';
import { analyzeMac } from '../lib/macLookup';
import { ouiDbSize } from '../lib/oui';
import { copyToClipboard } from '../lib/clipboard';
import { Chip, Row, SectionCard } from './ui';

export default function MacLookupCard() {
  const [mac, setMac] = useState('B8:69:F4:11:22:33');
  const res = useMemo(() => analyzeMac(mac), [mac]);

  return (
    <SectionCard title="MAC Address & Vendor OUI Lookup" icon={<Fingerprint size={16} color="var(--accent)" />}>
      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        <input className="input" value={mac} onChange={(e) => setMac(e.target.value)} placeholder="AA:BB:CC:DD:EE:FF" />
      </div>

      {!res.valid ? (
        <div style={{ fontSize: 12.5, color: 'var(--warn)' }}>{res.note}</div>
      ) : (
        <div className="card-soft" style={{ padding: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--muted)' }}>VENDOR / OUI {res.oui}</div>
              <div style={{ fontSize: 17, fontWeight: 900, color: 'var(--accent)' }}>{res.vendor}</div>
            </div>
            <div style={{ display: 'flex', gap: 5 }}>
              <Chip tone={res.isLocallyAdministered ? 'var(--warn)' : 'var(--good)'}>
                {res.isLocallyAdministered ? 'Private/Random' : 'Global IEEE'}
              </Chip>
              <Chip>{res.isMulticast ? 'Multicast' : 'Unicast'}</Chip>
            </div>
          </div>

          {[
            ['Colon', res.formats.colon],
            ['Dash', res.formats.dash],
            ['Cisco', res.formats.cisco],
            ['Hex Polos', res.formats.bare],
          ].map(([label, val]) => (
            <Row
              key={label}
              label={label}
              value={
                <button
                  onClick={() => copyToClipboard(val, `Format ${label} disalin`)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontFamily: 'ui-monospace, monospace', color: 'var(--text)' }}
                >
                  {val} <Copy size={12} color="var(--accent)" />
                </button>
              }
            />
          ))}
          <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 8 }}>{res.note}</div>
          <div style={{ fontSize: 11, color: 'var(--muted2)', marginTop: 4 }}>Database OUI lokal: {ouiDbSize().toLocaleString('id-ID')} prefix (offline)</div>
        </div>
      )}
    </SectionCard>
  );
}
