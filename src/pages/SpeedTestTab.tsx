import { History, Info, Trash2 } from 'lucide-react';
import { SectionCard } from '../components/ui';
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

  return (
    <div className="fade-in" style={{ display: 'grid', gap: 16 }}>
      <div>
        <h2 style={{ margin: 0, fontSize: 21, fontWeight: 900, color: 'var(--text)' }}>Penguji Kecepatan Real-time</h2>
        <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--muted)' }}>
          Uji kecepatan download, upload, ping, jitter, dan packet loss secara presisi pada server berkecepatan tinggi.
        </p>
      </div>

      <SpeedControlCard
        state={state}
        serverId={serverId}
        setServerId={setServerId}
        servers={servers}
        running={running}
        onStart={start}
        onStop={stop}
        phaseLabel={phaseLabel}
      />

      <SpeedResultCards state={{ ...state, serverName: state.serverName || server.name }} />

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
