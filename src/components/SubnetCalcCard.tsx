import { useMemo, useState } from 'react';
import { Copy, Network } from 'lucide-react';
import { calculateSubnet, isIpInCidr, splitSubnet } from '../lib/subnet';
import { analyzeIpv6, macToEui64 } from '../lib/ipv6';
import { generateRandomPrivateIp, ipRangeToCidrs, supernetTwoCidrs } from '../lib/cidrAggregate';
import { copyToClipboard } from '../lib/clipboard';
import { Chip, Metric, Row, SectionCard } from './ui';

export default function SubnetCalcCard() {
  const [mode, setMode] = useState<'ipv4' | 'vlsm' | 'range' | 'ipv6'>('ipv4');
  const [ip, setIp] = useState('192.168.1.10');
  const [cidr, setCidr] = useState(24);
  const [targetCidr, setTargetCidr] = useState(26);
  const [checkIp, setCheckIp] = useState('192.168.1.42');
  const [rangeStart, setRangeStart] = useState('192.168.1.0');
  const [rangeEnd, setRangeEnd] = useState('192.168.1.255');
  const [superB, setSuperB] = useState('192.168.2.0');
  const [ipv6Input, setIpv6Input] = useState('2001:db8:85a3::8a2e:370:7334/64');
  const [macInput, setMacInput] = useState('00:1A:2B:3C:4D:5E');

  const sub = useMemo(() => calculateSubnet(ip, cidr), [ip, cidr]);
  const vlsm = useMemo(() => splitSubnet(ip, cidr, targetCidr, 16), [ip, cidr, targetCidr]);
  const inSubnet = useMemo(() => (sub ? isIpInCidr(checkIp, `${sub.networkAddress}/${sub.cidr}`) : false), [checkIp, sub]);
  const rangeBlocks = useMemo(() => ipRangeToCidrs(rangeStart, rangeEnd), [rangeStart, rangeEnd]);
  const supernet = useMemo(() => supernetTwoCidrs(ip, cidr, superB, cidr), [ip, cidr, superB]);
  const v6 = useMemo(() => analyzeIpv6(ipv6Input), [ipv6Input]);
  const eui64 = useMemo(() => macToEui64(macInput), [macInput]);

  return (
    <SectionCard
      title="Kalkulator Subnet IPv4 / VLSM / CIDR / IPv6"
      icon={<Network size={16} color="var(--accent)" />}
    >
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
        {[
          { id: 'ipv4', label: 'IPv4 CIDR' },
          { id: 'vlsm', label: 'VLSM Splitter' },
          { id: 'range', label: 'Range & Supernet' },
          { id: 'ipv6', label: 'IPv6 & EUI-64' },
        ].map((t) => (
          <button key={t.id} onClick={() => setMode(t.id as typeof mode)} className={`pill-tab ${mode === t.id ? 'active' : ''}`}>
            {t.label}
          </button>
        ))}
      </div>

      {mode === 'ipv4' && (
        <div style={{ display: 'grid', gap: 12 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input className="input" value={ip} onChange={(e) => setIp(e.target.value)} placeholder="192.168.1.1" style={{ flex: '1 1 200px' }} />
            <input className="input" type="number" min={0} max={32} value={cidr} onChange={(e) => setCidr(Number(e.target.value || 0))} style={{ width: 90 }} />
            <button className="btn-ghost" onClick={() => setIp(generateRandomPrivateIp('192'))} style={{ fontSize: 12 }}>Acak</button>
          </div>
          <input type="range" min={0} max={32} value={cidr} onChange={(e) => setCidr(Number(e.target.value))} />

          {!sub ? (
            <div style={{ color: 'var(--bad)', fontSize: 12.5 }}>Format IPv4 tidak valid.</div>
          ) : (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10 }}>
                <Metric label="Network" value={<span style={{ fontSize: 15 }}>{sub.networkAddress}/{sub.cidr}</span>} sub={`Kelas ${sub.ipClass}`} tone="var(--accent)" />
                <Metric label="Broadcast" value={<span style={{ fontSize: 15 }}>{sub.broadcastAddress}</span>} sub={sub.ipType} />
                <Metric label="Usable Host" value={sub.usableHosts.toLocaleString('id-ID')} sub={`Total ${sub.totalAddresses.toLocaleString('id-ID')}`} tone="var(--good)" />
              </div>

              <div className="card-soft" style={{ padding: 14 }}>
                <Row label="Netmask" value={sub.netmask} mono />
                <Row label="Wildcard Mask" value={sub.wildcardMask} mono />
                <Row label="Range Host" value={`${sub.firstUsable} – ${sub.lastUsable}`} mono />
                <Row label="Hex IP" value={sub.hexIp} mono />
                <Row label="Integer IP" value={sub.integerIp.toLocaleString('en-US')} mono />
                <Row label="Binary IP" value={<span style={{ fontSize: 11 }}>{sub.binaryIp}</span>} mono />
                <Row label="Binary Mask" value={<span style={{ fontSize: 11 }}>{sub.binaryMask}</span>} mono />
              </div>

              <div className="card-soft" style={{ padding: 12 }}>
                <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--muted)', marginBottom: 6 }}>Cek IP dalam Subnet</div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <input className="input" value={checkIp} onChange={(e) => setCheckIp(e.target.value)} style={{ flex: '1 1 180px' }} />
                  <Chip tone={inSubnet ? 'var(--good)' : 'var(--bad)'}>{inSubnet ? 'TERMASUK' : 'DI LUAR'}</Chip>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {mode === 'vlsm' && (
        <div style={{ display: 'grid', gap: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 8 }}>
            <label style={{ display: 'grid', gap: 4 }}>
              <span style={{ fontSize: 11, color: 'var(--muted)' }}>Network Induk</span>
              <input className="input" value={ip} onChange={(e) => setIp(e.target.value)} />
            </label>
            <label style={{ display: 'grid', gap: 4 }}>
              <span style={{ fontSize: 11, color: 'var(--muted)' }}>CIDR Induk</span>
              <input className="input" type="number" min={0} max={32} value={cidr} onChange={(e) => setCidr(Number(e.target.value || 24))} />
            </label>
            <label style={{ display: 'grid', gap: 4 }}>
              <span style={{ fontSize: 11, color: 'var(--muted)' }}>Target Subnet</span>
              <input className="input" type="number" min={cidr} max={32} value={targetCidr} onChange={(e) => setTargetCidr(Number(e.target.value || cidr))} />
            </label>
          </div>
          <div style={{ display: 'grid', gap: 6, maxHeight: 300, overflow: 'auto' }}>
            {vlsm.map((b) => (
              <div key={b.network} className="card-soft" style={{ padding: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontWeight: 900, color: 'var(--accent)', fontFamily: 'ui-monospace, monospace' }}>{b.network}</span>
                  <Chip tone="var(--good)">{b.usable.toLocaleString('id-ID')} host</Chip>
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)', fontFamily: 'ui-monospace, monospace', marginTop: 3 }}>
                  Range: {b.range} · Bcast: {b.broadcast}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {mode === 'range' && (
        <div style={{ display: 'grid', gap: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
            <label style={{ display: 'grid', gap: 4 }}>
              <span style={{ fontSize: 11, color: 'var(--muted)' }}>IP Awal</span>
              <input className="input" value={rangeStart} onChange={(e) => setRangeStart(e.target.value)} />
            </label>
            <label style={{ display: 'grid', gap: 4 }}>
              <span style={{ fontSize: 11, color: 'var(--muted)' }}>IP Akhir</span>
              <input className="input" value={rangeEnd} onChange={(e) => setRangeEnd(e.target.value)} />
            </label>
          </div>
          <div style={{ display: 'grid', gap: 6, maxHeight: 200, overflow: 'auto' }}>
            {rangeBlocks.map((b) => (
              <div key={b.cidr} className="row-divider">
                <span style={{ fontFamily: 'ui-monospace, monospace', fontWeight: 800, color: 'var(--accent)' }}>{b.cidr}</span>
                <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>{b.first} – {b.last} ({b.count} IP)</span>
              </div>
            ))}
          </div>
          <div className="card-soft" style={{ padding: 12 }}>
            <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 6 }}>Supernetting Dua Jaringan (/{cidr})</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <input className="input" value={ip} onChange={(e) => setIp(e.target.value)} style={{ flex: '1 1 130px' }} />
              <input className="input" value={superB} onChange={(e) => setSuperB(e.target.value)} style={{ flex: '1 1 130px' }} />
              <Chip tone="var(--accent)">Supernet: {supernet || '-'}</Chip>
            </div>
          </div>
        </div>
      )}

      {mode === 'ipv6' && (
        <div style={{ display: 'grid', gap: 12 }}>
          <label style={{ display: 'grid', gap: 4 }}>
            <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--muted)' }}>Alamat IPv6 / Prefix</span>
            <input className="input" value={ipv6Input} onChange={(e) => setIpv6Input(e.target.value)} />
          </label>
          {!v6 ? (
            <div style={{ color: 'var(--bad)', fontSize: 12.5 }}>Format IPv6 tidak valid.</div>
          ) : (
            <div className="card-soft" style={{ padding: 14 }}>
              <Row label="Tipe" value={v6.type} valueColor="var(--accent)" />
              <Row label="Kompresi" value={v6.compressed} mono />
              <Row label="Ekspansi Penuh" value={<span style={{ fontSize: 11 }}>{v6.expanded}</span>} mono />
              <Row label="Network Prefix" value={v6.networkPrefix} mono />
              <Row label="Jumlah Subnet /64" value={v6.totalSubnets64} mono />
              <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 8 }}>{v6.note}</div>
            </div>
          )}

          <div className="card-soft" style={{ padding: 12 }}>
            <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 6 }}>Generator EUI-64 dari MAC Address</div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <input className="input" value={macInput} onChange={(e) => setMacInput(e.target.value)} style={{ flex: '1 1 180px' }} />
              {eui64 && (
                <button className="btn-ghost" onClick={() => copyToClipboard(eui64, 'IPv6 EUI-64 disalin')} style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Copy size={13} /> {eui64}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </SectionCard>
  );
}
