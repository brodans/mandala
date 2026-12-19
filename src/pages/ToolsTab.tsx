import { useState } from 'react';
import { BookOpen, Globe, Network, RadioTower, Search, Server, Settings } from 'lucide-react';
import { SectionCard, Metric, EmptyState, InfoNote, PageHeader } from '../components/ui';
import { showToast } from '../lib/toast';
import CustomSelect from '../components/CustomSelect';
import PingPanel from '../components/PingPanel';
import DnsBenchmarkCard from '../components/DnsBenchmarkCard';
import SubnetCalcCard from '../components/SubnetCalcCard';
import MacLookupCard from '../components/MacLookupCard';
import RfCalculatorCard from '../components/RfCalculatorCard';
import BandwidthCalcCard from '../components/BandwidthCalcCard';
import PortReferenceCard from '../components/PortReferenceCard';
import HttpStatusCard from '../components/HttpStatusCard';
import GlossaryCard from '../components/GlossaryCard';
import AsnDirectoryCard from '../components/AsnDirectoryCard';
import SecurityChecklistCard from '../components/SecurityChecklistCard';
import AboutCard from '../components/AboutCard';
import RuntimeInfoCard from '../components/RuntimeInfoCard';
import PermissionCenterCard from '../components/PermissionCenterCard';
import { dohLookup, fetchPublicIpInfo, httpCheck, type DnsResult, type HttpCheckResult, type PublicIpInfo } from '../lib/networkTools';

type ToolSection = 'diag' | 'subnet' | 'rf' | 'ref' | 'system';

const TOOL_SECTIONS: { id: ToolSection; label: string; icon: React.ReactNode }[] = [
  { id: 'diag', label: 'Diagnostik', icon: <Globe size={13} /> },
  { id: 'subnet', label: 'Subnet & IP', icon: <Network size={13} /> },
  { id: 'rf', label: 'RF & Bandwidth', icon: <RadioTower size={13} /> },
  { id: 'ref', label: 'Referensi', icon: <BookOpen size={13} /> },
  { id: 'system', label: 'Audit & Izin', icon: <Settings size={13} /> },
];

export default function ToolsTab() {
  const [section, setSection] = useState<ToolSection>('diag');

  const [url, setUrl] = useState('https://www.google.com/generate_204');
  const [httpResult, setHttpResult] = useState<HttpCheckResult | null>(null);
  const [httpLoading, setHttpLoading] = useState(false);

  const [domain, setDomain] = useState('google.com');
  const [dnsType, setDnsType] = useState('A');
  const [dnsResults, setDnsResults] = useState<DnsResult[]>([]);
  const [dnsError, setDnsError] = useState('');
  const [dnsLoading, setDnsLoading] = useState(false);

  const [ipInfo, setIpInfo] = useState<PublicIpInfo | null>(null);
  const [ipLoading, setIpLoading] = useState(false);

  const runHttp = async () => {
    setHttpLoading(true);
    try { setHttpResult(await httpCheck(url)); } finally { setHttpLoading(false); }
  };

  const runDns = async () => {
    setDnsLoading(true);
    setDnsError('');
    try { setDnsResults(await dohLookup(domain.trim(), dnsType)); }
    catch (e: any) { setDnsError(e?.message || 'Gagal'); setDnsResults([]); }
    finally { setDnsLoading(false); }
  };

  const runIp = async () => {
    setIpLoading(true);
    try { setIpInfo(await fetchPublicIpInfo()); } finally { setIpLoading(false); }
  };

  return (
    <div className="fade-in" style={{ display: 'grid', gap: 16 }}>
      <PageHeader
        icon={<Globe size={20} />}
        title="Network Engineering Suite"
        subtitle="Kumpulan tools diagnostik jaringan, kalkulator, referensi teknis, dan audit sistem dalam satu menu."
      />
      <div className="card" style={{ padding: 14 }}>
        <div style={{ display: 'flex', gap: 7, overflowX: 'auto', paddingBottom: 2 }}>
          {TOOL_SECTIONS.map((s) => (
            <button key={s.id} onClick={() => setSection(s.id)} className={`pill-tab ${section === s.id ? 'active' : ''}`}>
              {s.icon} {s.label}
            </button>
          ))}
        </div>
      </div>

      {section === 'diag' && (
        <div className="fade-in" style={{ display: 'grid', gap: 16 }}>
          <PingPanel />

          <SectionCard title="HTTP Check" icon={<Globe size={16} color="var(--accent)" />}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <input className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com" style={{ flex: '1 1 240px' }} />
              <button className="btn-primary" onClick={runHttp} disabled={httpLoading}>{httpLoading ? 'Mengecek...' : 'Cek HTTP'}</button>
            </div>
            {httpResult && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 10, marginTop: 14 }}>
                <Metric label="Status" value={httpResult.status || '-'} sub={httpResult.ok ? 'OK' : (httpResult.error || 'Gagal')} tone={httpResult.ok ? 'var(--good)' : 'var(--bad)'} />
                <Metric label="Waktu" value={`${httpResult.ms.toFixed(0)} ms`} sub="Response time" />
                <Metric label="Ukuran" value={httpResult.bytes != null ? `${httpResult.bytes} B` : '-'} sub="Body size" />
                <Metric label="Content-Type" value={<span style={{ fontSize: 12.5, wordBreak: 'break-word' }}>{httpResult.contentType || '-'}</span>} sub="Header" />
                <div style={{ gridColumn: '1 / -1', display:'flex', justifyContent:'flex-end' }}>
                  <button className="btn-ghost" style={{ padding:'7px 10px', fontSize:12 }} onClick={async () => {
                    try { await navigator.clipboard.writeText(JSON.stringify(httpResult, null, 2)); showToast('Hasil HTTP disalin.', 'success'); } catch { showToast('Gagal menyalin hasil.', 'error'); }
                  }}>Copy Hasil</button>
                </div>
              </div>
            )}
          </SectionCard>

          <SectionCard title="DNS Lookup (DoH Cloudflare)" icon={<Search size={16} color="var(--accent)" />} right={dnsResults.length > 0 ? <button className="btn-ghost" style={{ padding:'7px 10px', fontSize:12 }} onClick={async () => { try { await navigator.clipboard.writeText(JSON.stringify(dnsResults, null, 2)); showToast('Hasil DNS disalin.', 'success'); } catch { showToast('Gagal menyalin hasil DNS.', 'error'); } }}>Copy</button> : undefined}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <input className="input" value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="domain.com" style={{ flex: '1 1 200px' }} />
              <CustomSelect
                value={dnsType}
                onChange={setDnsType}
                options={['A','AAAA','CNAME','MX','TXT','NS'].map((t) => ({ value: t, label: t }))}
                style={{ width: 130, flex: '0 0 130px' }}
              />
              <button className="btn-primary" onClick={runDns} disabled={dnsLoading}>{dnsLoading ? 'Mencari...' : 'Lookup'}</button>
            </div>
            {dnsError && <div style={{ marginTop: 12, color: 'var(--bad)', fontSize: 13 }}>{dnsError}</div>}
            <div style={{ marginTop: 12, display: 'grid', gap: 8 }}>
              {dnsResults.length === 0 && !dnsError ? (
                <EmptyState text="Belum ada hasil DNS." />
              ) : dnsResults.map((r, i) => (
                <div key={i} className="card-soft" style={{ padding: 12 }}>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{r.name} <span style={{ color: 'var(--accent)' }}>({r.type})</span></div>
                  <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4, wordBreak: 'break-word' }}>{r.data}</div>
                  <div style={{ fontSize: 11, color: 'var(--muted2)', marginTop: 4 }}>TTL: {r.ttl ?? '-'}</div>
                </div>
              ))}
            </div>
          </SectionCard>

          <DnsBenchmarkCard />

          <SectionCard
            title="Info IP Publik"
            icon={<Server size={16} color="var(--accent)" />}
            right={<div style={{ display:'flex', gap: 8 }}>
               {ipInfo?.ip && <button className="btn-ghost" onClick={async () => { try { await navigator.clipboard.writeText(ipInfo.ip || ''); showToast('IP disalin.', 'success'); } catch { showToast('Gagal menyalin IP.', 'error'); } }} style={{ padding: '7px 10px', fontSize: 12 }}>Copy IP</button>}
              <button className="btn-ghost" onClick={runIp} disabled={ipLoading} style={{ padding: '7px 10px', fontSize: 12 }}>{ipLoading ? 'Memuat...' : 'Ambil Info'}</button>
            </div>}
          >
            {!ipInfo ? (
              <EmptyState text="Belum ada data IP publik." />
            ) : ipInfo.error ? (
              <div style={{ color: 'var(--bad)', fontSize: 13 }}>{ipInfo.error}</div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 10 }}>
                <Metric label="IP" value={<span style={{ fontSize: 15 }}>{ipInfo.ip || '-'}</span>} sub="Public IP" />
                <Metric label="ISP/Org" value={<span style={{ fontSize: 13.5 }}>{ipInfo.org || '-'}</span>} sub="Provider" />
                <Metric label="Lokasi" value={<span style={{ fontSize: 13.5 }}>{[ipInfo.city, ipInfo.region].filter(Boolean).join(', ') || '-'}</span>} sub={ipInfo.country || '-'} />
                <Metric label="Timezone" value={ipInfo.timezone || '-'} sub="Zona waktu" />
              </div>
            )}
            <InfoNote>
              Memakai layanan publik (DoH Cloudflare / ipapi.co) untuk diagnostik jaringan. Hasil tergantung koneksi dan ketersediaan layanan.
            </InfoNote>
          </SectionCard>
        </div>
      )}

      {section === 'subnet' && (
        <div className="fade-in" style={{ display: 'grid', gap: 16 }}>
          <SubnetCalcCard />
          <MacLookupCard />
          <AsnDirectoryCard />
        </div>
      )}

      {section === 'rf' && (
        <div className="fade-in" style={{ display: 'grid', gap: 16 }}>
          <RfCalculatorCard />
          <BandwidthCalcCard />
        </div>
      )}

      {section === 'ref' && (
        <div className="fade-in" style={{ display: 'grid', gap: 16 }}>
          <PortReferenceCard />
          <HttpStatusCard />
          <GlossaryCard />
        </div>
      )}

      {section === 'system' && (
        <div className="fade-in" style={{ display: 'grid', gap: 16 }}>
          <SecurityChecklistCard />
          <PermissionCenterCard />
          <RuntimeInfoCard />
          <AboutCard />
        </div>
      )}
    </div>
  );
}
