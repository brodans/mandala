import { useEffect, useState } from 'react';
import { Gauge, Globe, History, Info, Trash2 } from 'lucide-react';
import { SectionCard, PageHeader, Chip, Row } from '../components/ui';
import SpeedResultCards from '../components/SpeedResultCards';
import SpeedControlCard from '../components/SpeedControlCard';
import SpeedHistoryList from '../components/SpeedHistoryList';
import SpeedAnalyticsCard from '../components/SpeedAnalyticsCard';
import ActivitySuitabilityCard from '../components/ActivitySuitabilityCard';
import BandwidthCalcCard from '../components/BandwidthCalcCard';
import PingPanel from '../components/PingPanel';
import { useSpeedTest } from '../hooks/useSpeedTest';

const phaseLabel: Record<string, string> = {
  idle: 'Siap Menguji',
  ping: 'Mengukur Ping & Jitter...',
  download: 'Mengukur Download...',
  upload: 'Mengukur Upload...',
  complete: 'Pengujian Selesai',
  error: 'Pengujian Gagal',
};

export default function SpeedTestTab() {
  const { serverId, setServerId, server, state, running, start, stop, history, clearHistory, servers } = useSpeedTest();
  const [netInfo, setNetInfo] = useState<Record<string,string>>({});
  useEffect(() => {
    (async () => {
      try {
        const r = await fetch('https://1.1.1.1/cdn-cgi/trace');
        const t = await r.text();
        const obj: Record<string,string> = {};
        t.split('\n').forEach(line => { const i=line.indexOf('='); if(i>0) obj[line.slice(0,i)] = line.slice(i+1); });
        setNetInfo(obj);
      } catch {}
    })();
  }, []);

  return (
    <div className="fade-in" style={{ display: 'grid', gap: 16 }}>
      <PageHeader
        icon={<Gauge size={20} />}
        title="Penguji Kecepatan Real-time"
        subtitle="Uji kecepatan download, upload, ping, jitter, dan packet loss dengan speedometer dan pemilihan server otomatis (terdekat)."
        right={<Chip tone={running ? 'var(--good)' : state.phase === 'complete' ? 'var(--good)' : 'var(--muted)'}>{phaseLabel[state.phase]}</Chip>}
      />

      <SpeedControlCard
        state={{ ...state, serverName: state.serverName || server.name }}
        serverId={serverId}
        setServerId={setServerId}
        servers={servers}
        running={running}
        onStart={start}
        onStop={stop}
        phaseLabel={phaseLabel}
      />

      <SpeedResultCards state={{ ...state, serverName: state.serverName || server.name }} />

      {(netInfo.ip || netInfo.loc || netInfo.colo) && (
        <SectionCard title="Info Jaringan" icon={<Globe size={16} color="var(--accent)" />}>
          <div style={{ display:'grid', gap: 8 }}>
            <Row label="IP Publik" value={netInfo.ip || '-'} />
            <Row label="Lokasi (Edge)" value={[netInfo.loc, netInfo.colo].filter(Boolean).join(' / ') || '-'} />
            <Row label="Provider/ASN" value={netInfo.asn ? `AS${netInfo.asn}` : '-'} />
            <Row label="Protokol" value={netInfo.http || netInfo.visit_scheme || '-'} />
          </div>
        </SectionCard>
      )}

      <ActivitySuitabilityCard dlMbps={state.downloadMbps} ulMbps={state.uploadMbps} pingMs={state.pingMs} />
      <SpeedAnalyticsCard history={history} />

      <PingPanel />

      <BandwidthCalcCard />

      {history.length > 0 && (
        <SectionCard
          title={`Riwayat Tes (${history.length})`}
          icon={<History size={16} color="var(--accent)" />}
          right={
            <button onClick={clearHistory} style={{ color: 'var(--bad)', fontSize: 12, fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Trash2 size={13} /> Hapus
            </button>
          }
        >
          <SpeedHistoryList items={history.slice(0, 10)} />
        </SectionCard>
      )}

      <SectionCard title="Tentang Tes" icon={<Info size={16} color="var(--accent)" />}>
        <div style={{ color: 'var(--muted)', fontSize: 12.5, lineHeight: 1.75 }}>
          Tes menggunakan endpoint Cloudflare untuk mengukur <b style={{ color: 'var(--text)' }}>ping</b> (rata-rata),{' '}
          <b style={{ color: 'var(--text)' }}>jitter</b> (variasi), <b style={{ color: 'var(--text)' }}>packet loss</b> (estimasi),{' '}
          <b style={{ color: 'var(--text)' }}>download</b> (multi-stream), dan <b style={{ color: 'var(--text)' }}>upload</b> (POST payload).
        </div>
      </SectionCard>
    </div>
  );
}
