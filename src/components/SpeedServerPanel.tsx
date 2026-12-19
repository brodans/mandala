import { Server, Wifi } from 'lucide-react';
import { SectionCard, Chip, Metric } from './ui';
import type { SpeedTestServer } from '../types';

interface Props {
  servers: SpeedTestServer[];
  serverId: string;
  setServerId: (id: string) => void;
  serverPings: Record<string, number | null>;
  pingingServers: boolean;
  onPingAll: () => void;
  running: boolean;
}

export default function SpeedServerPanel({
  servers, serverId, setServerId, serverPings, pingingServers, onPingAll, running,
}: Props) {
  const pinged = Object.values(serverPings).filter((v): v is number => typeof v === 'number');
  const fastest = pinged.length ? Math.min(...pinged) : null;

  return (
    <SectionCard
      title="Server & Ping"
      icon={<Server size={16} color="var(--accent)" />}
      right={
        <button
          className="btn-ghost"
          onClick={onPingAll}
          disabled={pingingServers || running}
          style={{ padding: '7px 10px', display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}
        >
          <Wifi size={14} /> {pingingServers ? 'Mengukur ping...' : 'Ping Semua Server'}
        </button>
      }
    >
      <div style={{ display: 'grid', gap: 12 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
          <Metric label="Server Tersedia" value={String(Math.max(0, servers.length - 1))} sub="Server bawaan" />
          <Metric
            label="Ping Tercepat"
            value={fastest != null ? `${fastest} ms` : '-'}
            sub={pinged.length ? `${pinged.length} server terukur` : 'Tekan "Ping Semua Server"'}
            tone={fastest != null && fastest < 80 ? 'var(--good)' : 'var(--accent)'}
          />
        </div>

        <div style={{ display: 'grid', gap: 8 }}>
          {servers.map((s) => {
            const ms = serverPings[s.id];
            const active = serverId === s.id;
            return (
              <div
                key={s.id}
                className="card-soft"
                style={{
                  padding: 10,
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap',
                  border: `1px solid ${active ? 'color-mix(in srgb, var(--accent) 40%, transparent)' : 'var(--border-subtle)'}`,
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--text)', wordBreak: 'break-word' }}>
                    {s.name}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2, wordBreak: 'break-word' }}>{s.location}</div>
                </div>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                  {s.id !== 'auto' && (
                    <Chip tone={typeof ms === 'number' ? (ms < 80 ? 'var(--good)' : ms < 160 ? 'var(--warn)' : 'var(--bad)') : 'var(--muted)'}>
                      {typeof ms === 'number' ? `${ms} ms` : pingingServers ? '...' : '-'}
                    </Chip>
                  )}
                  <button
                    className={active ? 'btn-primary' : 'btn-ghost'}
                    disabled={running}
                    onClick={() => setServerId(s.id)}
                    style={{ padding: '6px 10px', fontSize: 11.5 }}
                  >
                    {active ? 'Dipilih' : 'Pilih'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </SectionCard>
  );
}
