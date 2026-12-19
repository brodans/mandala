import { useState } from 'react';
import { Plus, Server, Trash2, Wifi } from 'lucide-react';
import { SectionCard, InfoNote, Chip, Metric } from './ui';
import { showAlert } from '../lib/uiDialog';
import type { SpeedTestServer } from '../types';

interface Props {
  servers: SpeedTestServer[];
  customServers: SpeedTestServer[];
  serverId: string;
  setServerId: (id: string) => void;
  serverPings: Record<string, number | null>;
  pingingServers: boolean;
  onPingAll: () => void;
  onAdd: (input: { name: string; downloadUrl: string; uploadUrl: string }) => SpeedTestServer;
  onRemove: (id: string) => void;
  running: boolean;
}

export default function SpeedServerPanel({
  servers, customServers, serverId, setServerId, serverPings, pingingServers,
  onPingAll, onAdd, onRemove, running,
}: Props) {
  const [name, setName] = useState('');
  const [downloadUrl, setDownloadUrl] = useState('');
  const [uploadUrl, setUploadUrl] = useState('');

  const pinged = Object.values(serverPings).filter((v): v is number => typeof v === 'number');
  const fastest = pinged.length ? Math.min(...pinged) : null;

  const submit = () => {
    try {
      const created = onAdd({ name, downloadUrl, uploadUrl });
      setName('');
      setDownloadUrl('');
      setUploadUrl('');
      showAlert(`Server "${created.name}" ditambahkan dan dipilih.`, { title: 'Server Kustom' });
    } catch (e: any) {
      showAlert(String(e?.message || e), { title: 'Server Kustom' });
    }
  };

  return (
    <SectionCard
      title="Manajemen Server & Ping"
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
          <Metric label="Server Terdaftar" value={String(servers.length)} sub={`${customServers.length} kustom • ${servers.length - customServers.length} bawaan`} />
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
                    {s.name} {s.custom && <span style={{ fontSize: 10, color: 'var(--accent)', fontWeight: 700 }}>KUSTOM</span>}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2, wordBreak: 'break-all' }}>{s.location} • {s.host}</div>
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
                  {s.custom && (
                    <button
                      className="btn-ghost"
                      disabled={running}
                      onClick={() => onRemove(s.id)}
                      style={{ padding: '6px 8px', color: 'var(--bad)' }}
                      title="Hapus server kustom"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="card-soft" style={{ padding: 12, display: 'grid', gap: 10 }}>
          <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--text)' }}>Tambah Server Kustom</div>
          <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>Server harus mengizinkan CORS dan mendukung endpoint download/upload aksesibel dari WebView.</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 10 }}>
            <label style={{ display: 'grid', gap: 5 }}>
              <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700 }}>Nama Server</span>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Contoh: VPS Jakarta" />
            </label>
            <label style={{ display: 'grid', gap: 5 }}>
              <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700 }}>Download URL</span>
              <input className="input" value={downloadUrl} onChange={(e) => setDownloadUrl(e.target.value)} placeholder="https://host/file?bytes=50000000" />
            </label>
            <label style={{ display: 'grid', gap: 5 }}>
              <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700 }}>Upload URL (POST)</span>
              <input className="input" value={uploadUrl} onChange={(e) => setUploadUrl(e.target.value)} placeholder="https://host/upload" />
            </label>
          </div>
          <div>
            <button className="btn-primary" disabled={running} onClick={submit} style={{ padding: '9px 12px', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Plus size={14} /> Tambah &amp; Pilih Server
            </button>
          </div>
        </div>

        <InfoNote>
          Mode <b>Auto (Terdekat)</b> mengukur ping tiap server lalu memilih latency terendah sebelum tes dimulai, sehingga server kustom dari jaringan lokal/VPS terdekat ikut dipertimbangkan. Ping server juga menampilkan jitter pada tes penuh.
        </InfoNote>
      </div>
    </SectionCard>
  );
}
