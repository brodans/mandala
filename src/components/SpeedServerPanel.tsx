import { useState } from 'react';
import { Server, Wifi } from 'lucide-react';
import { Plus, Trash2 } from 'lucide-react';
import { SectionCard, Chip, Metric } from './ui';
import type { SpeedTestServer } from '../types';
import { showAlert } from '../lib/uiDialog';

interface Props {
  servers: SpeedTestServer[];
  serverId: string;
  setServerId: (id: string) => void;
  serverPings: Record<string, number | null>;
  pingingServers: boolean;
  onPingAll: () => void;
  running: boolean;
  onAddServer: (name: string, location: string, downloadUrl: string, uploadUrl: string) => void;
  onRemoveServer: (id: string) => void;
}

export default function SpeedServerPanel({
  servers, serverId, setServerId, serverPings, pingingServers, onPingAll, running, onAddServer, onRemoveServer,
}: Props) {
  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [downloadUrl, setDownloadUrl] = useState('');
  const [uploadUrl, setUploadUrl] = useState('');
  const [formError, setFormError] = useState('');
  const pinged = Object.values(serverPings).filter((v): v is number => typeof v === 'number');
  const fastest = pinged.length ? Math.min(...pinged) : null;

  const addServer = () => {
    try {
      onAddServer(name, location, downloadUrl, uploadUrl);
      setName('');
      setLocation('');
      setDownloadUrl('');
      setUploadUrl('');
      setFormError('');
      setFormOpen(false);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Server tidak valid.');
      void showAlert(error instanceof Error ? error.message : 'Server tidak valid.', { title: 'Server Custom' });
    }
  };

  return (
    <SectionCard
      title="Server & Ping"
      icon={<Server size={16} color="var(--accent)" />}
      right={
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button className="btn-ghost" onClick={onPingAll} disabled={pingingServers || running} style={{ padding: '7px 10px', display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            <Wifi size={14} /> {pingingServers ? 'Mengukur ping...' : 'Ping Semua Server'}
          </button>
          <button className="btn-ghost" onClick={() => setFormOpen((open) => !open)} disabled={running || pingingServers} style={{ padding: '7px 10px', display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            <Plus size={14} /> Tambah Server
          </button>
        </div>
      }
    >
      <div style={{ display: 'grid', gap: 12 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
          <Metric label="Server Tersedia" value={String(Math.max(0, servers.length - 1))} sub={`${servers.filter((server) => !server.custom && server.id !== 'auto').length} bawaan · ${servers.filter((server) => server.custom).length} custom`} />
          <Metric
            label="Ping Tercepat"
            value={fastest != null ? `${fastest} ms` : '-'}
            sub={pinged.length ? `${pinged.length} server terukur` : 'Tekan "Ping Semua Server"'}
            tone={fastest != null && fastest < 80 ? 'var(--good)' : 'var(--accent)'}
          />
        </div>

        {formOpen && (
          <div className="card-soft" style={{ padding: 12, display: 'grid', gap: 10 }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--text)' }}>Endpoint HTTPS custom</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 180px), 1fr))', gap: 8 }}>
              <label style={{ display: 'grid', gap: 5 }}>
                <span style={{ fontSize: 11, color: 'var(--muted)' }}>Nama server</span>
                <input className="input" value={name} onChange={(event) => setName(event.target.value)} maxLength={48} placeholder="Server kantor" />
              </label>
              <label style={{ display: 'grid', gap: 5 }}>
                <span style={{ fontSize: 11, color: 'var(--muted)' }}>Lokasi / catatan</span>
                <input className="input" value={location} onChange={(event) => setLocation(event.target.value)} maxLength={64} placeholder="Opsional" />
              </label>
              <label style={{ display: 'grid', gap: 5 }}>
                <span style={{ fontSize: 11, color: 'var(--muted)' }}>URL download</span>
                <input className="input" type="url" inputMode="url" value={downloadUrl} onChange={(event) => setDownloadUrl(event.target.value)} placeholder="https://host.example/download" />
              </label>
              <label style={{ display: 'grid', gap: 5 }}>
                <span style={{ fontSize: 11, color: 'var(--muted)' }}>URL upload</span>
                <input className="input" type="url" inputMode="url" value={uploadUrl} onChange={(event) => setUploadUrl(event.target.value)} placeholder="https://host.example/upload" />
              </label>
            </div>
            <div style={{ fontSize: 11, color: 'var(--muted2)', lineHeight: 1.5 }}>Memerlukan server speed-test yang menerima GET download dan POST upload serta CORS yang sesuai. URL harus HTTPS; endpoint disimpan lokal.</div>
            {formError && <div role="alert" style={{ color: 'var(--bad)', fontSize: 12 }}>{formError}</div>}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn-primary" onClick={addServer} disabled={running || pingingServers} style={{ padding: '8px 12px' }}>Simpan Server</button>
              <button className="btn-ghost" onClick={() => { setFormOpen(false); setFormError(''); }} style={{ padding: '8px 12px' }}>Batal</button>
            </div>
          </div>
        )}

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
                  {s.custom && <button className="btn-ghost" title={`Hapus ${s.name}`} aria-label={`Hapus server ${s.name}`} disabled={running || pingingServers} onClick={() => onRemoveServer(s.id)} style={{ minHeight: 36, padding: '6px 9px' }}><Trash2 size={14} /></button>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </SectionCard>
  );
}
