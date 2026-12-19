import { useMemo, useState } from 'react';
import { Copy, Hash } from 'lucide-react';
import { ANDROID_SECRET_CODES, SECRET_CODE_VENDORS } from '../data/secretCodes';
import { copyToClipboard } from '../lib/clipboard';
import { Chip, SectionCard } from './ui';

export default function SecretCodesPanel() {
  const [vendor, setVendor] = useState<string>('Semua');

  const codes = useMemo(
    () => ANDROID_SECRET_CODES.filter((c) => vendor === 'Semua' || c.vendor === vendor),
    [vendor]
  );

  return (
    <SectionCard title={`Kode Dialer Diagnostik Android (${codes.length})`} icon={<Hash size={16} color="var(--accent)" />}>
      <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4, marginBottom: 12 }}>
        {SECRET_CODE_VENDORS.map((v) => (
          <button key={v} onClick={() => setVendor(v)} className={`pill-tab ${vendor === v ? 'active' : ''}`}>
            {v}
          </button>
        ))}
      </div>

      <div style={{ display: 'grid', gap: 8, maxHeight: 380, overflow: 'auto', paddingRight: 2 }}>
        {codes.map((c) => (
          <div key={`${c.vendor}-${c.code}`} className="card-soft" style={{ padding: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                <span style={{ fontFamily: 'ui-monospace, monospace', fontWeight: 900, fontSize: 13.5, color: 'var(--accent)' }}>{c.code}</span>
                <Chip tone={c.safety === 'Aman' ? 'var(--good)' : 'var(--warn)'}>{c.safety}</Chip>
                <Chip>{c.vendor}</Chip>
              </div>
              <div style={{ fontWeight: 800, fontSize: 13, color: 'var(--text)', marginTop: 4 }}>{c.title}</div>
              <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2 }}>{c.description}</div>
            </div>
            <button
              className="btn-ghost"
              onClick={() => copyToClipboard(c.code, `Kode ${c.code} disalin`)}
              style={{ padding: 8, flexShrink: 0 }}
              title="Salin kode"
            >
              <Copy size={14} />
            </button>
          </div>
        ))}
      </div>
    </SectionCard>
  );
}
