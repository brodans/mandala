import { useEffect, useState } from 'react';
import { Copy, Download, Gauge, Globe, History, Info, Share2, Trash2 } from 'lucide-react';
import { SectionCard, PageHeader, Chip, Row } from '../components/ui';
import SpeedResultCards from '../components/SpeedResultCards';
import SpeedControlCard from '../components/SpeedControlCard';
import SpeedHistoryList from '../components/SpeedHistoryList';
import SpeedAnalyticsCard from '../components/SpeedAnalyticsCard';
import SpeedServerPanel from '../components/SpeedServerPanel';
import ActivitySuitabilityCard from '../components/ActivitySuitabilityCard';
import BandwidthCalcCard from '../components/BandwidthCalcCard';
import PingPanel from '../components/PingPanel';
import { useSpeedTest } from '../hooks/useSpeedTest';
import { classifySpeed, formatHistoryCsv, formatSpeedSummary } from '../lib/speedReport';
import { shareText } from '../lib/bridge';

const phaseLabel: Record<string, string> = {
  idle: 'Siap Menguji',
  ping: 'Mengukur Ping & Jitter...',
  download: 'Mengukur Download...',
  upload: 'Mengukur Upload...',
  complete: 'Pengujian Selesai',
  error: 'Pengujian Gagal',
};

export default function SpeedTestTab() {
  const {
    serverId, setServerId, server, state, running, start, stop, history, clearHistory, servers,
    config, updateConfig, customServers, addCustomServer, removeCustomServer,
    serverPings, pingingServers, pingAllServers,
  } = useSpeedTest();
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
        subtitle="Uji download, upload, ping, jitter, packet loss, bufferbloat, dan server otomatis terdekat dengan speedometer profesional."
        right={<Chip tone={running ? 'var(--good)' : state.phase === 'complete' ? 'var(--good)' : 'var(--muted)'}>{phaseLabel[state.phase]}</Chip>}
      />

      <SpeedControlCard
        state={{ ...state, serverName: state.serverName || server.name }}
        serverId={serverId}
        setServerId={setServerId}
        servers={servers}
        serverPings={serverPings}
        config={config}
        onConfigChange={updateConfig}
        running={running}
        onStart={start}
        onStop={stop}
        phaseLabel={phaseLabel}
      />

      <SpeedServerPanel
        servers={servers}
        customServers={customServers}
        serverId={serverId}
        setServerId={setServerId}
        serverPings={serverPings}
        pingingServers={pingingServers}
        onPingAll={pingAllServers}
        onAdd={addCustomServer}
        onRemove={removeCustomServer}
        running={running}
      />

      <SpeedResultCards state={{ ...state, serverName: state.serverName || server.name }} />

      {state.phase === 'complete' && (() => {
        const grade = classifySpeed(state.downloadMbps, state.uploadMbps, state.pingMs);
        const summary = formatSpeedSummary({ ...state, serverName: state.serverName || server.name });
        return (
          <SectionCard title="Ringkasan & Aksi" icon={<Info size={16} color="var(--accent)" />} right={<Chip tone={grade.tone}>{grade.label}</Chip>}>
            <div style={{ display: 'grid', gap: 10 }}>
              <div style={{ fontSize: 12.5, color: 'var(--muted)', lineHeight: 1.6 }}>{grade.note}</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button className="btn-ghost" onClick={() => { navigator.clipboard?.writeText(summary).catch(() => {}); }} style={{ padding: '8px 10px', display: 'inline-flex', alignItems: 'center', gap: 6 }}><Copy size={14} /> Copy Ringkasan</button>
                <button className="btn-ghost" onClick={() => { shareText(summary); }} style={{ padding: '8px 10px', display: 'inline-flex', alignItems: 'center', gap: 6 }}><Share2 size={14} /> Share</button>
              </div>
              <textarea className="input" readOnly value={summary} style={{ minHeight: 120, fontFamily: 'ui-monospace, monospace', fontSize: 12 }} />
            </div>
          </SectionCard>
        );
      })()}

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
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <button
                onClick={() => {
                  const csv = formatHistoryCsv(history);
                  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
                  const a = document.createElement('a');
                  a.href = URL.createObjectURL(blob);
                  a.download = `mandala-speed-history-${Date.now()}.csv`;
                  a.click();
                  URL.revokeObjectURL(a.href);
                }}
                style={{ color: 'var(--accent)', fontSize: 12, fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 4 }}
              >
                <Download size={13} /> CSV
              </button>
              <button onClick={clearHistory} style={{ color: 'var(--bad)', fontSize: 12, fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Trash2 size={13} /> Hapus
              </button>
            </div>
          }
        >
          <SpeedHistoryList items={history.slice(0, 10)} />
        </SectionCard>
      )}

      <SectionCard title="Tentang Tes" icon={<Info size={16} color="var(--accent)" />}>
        <div style={{ color: 'var(--muted)', fontSize: 12.5, lineHeight: 1.75 }}>
          Tes default menggunakan endpoint Cloudflare (dapat ditambah server kustom dengan CORS) untuk mengukur <b style={{ color: 'var(--text)' }}>ping</b> (rata-rata),{' '}
          <b style={{ color: 'var(--text)' }}>jitter</b> (variasi), <b style={{ color: 'var(--text)' }}>packet loss</b> (estimasi),{' '}
          <b style={{ color: 'var(--text)' }}>download</b> (multi-stream), <b style={{ color: 'var(--text)' }}>upload</b> (POST payload), serta <b style={{ color: 'var(--text)' }}>loaded ping</b> saat link jenuh untuk menilai bufferbloat. Durasi, jumlah thread, dan jumlah sampel ping dapat diatur dari Pengaturan Tes.
        </div>
      </SectionCard>
    </div>
  );
}
