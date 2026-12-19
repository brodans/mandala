import { useState } from 'react';
import { Activity, Battery, Cpu, HardDrive, RefreshCw, Smartphone, Thermometer, Wifi } from 'lucide-react';
import { SectionCard, Row, EmptyState, PageHeader } from '../components/ui';
import DeviceHealthCard from '../components/DeviceHealthCard';
import { useDeviceInfo } from '../hooks/useDeviceInfo';

type HardwareSubTab = 'soc' | 'device' | 'system' | 'battery' | 'thermal' | 'sensors' | 'network';

const subTabs: { id: HardwareSubTab; label: string; icon: React.ReactNode }[] = [
  { id: 'soc', label: 'SoC', icon: <Cpu size={13} /> },
  { id: 'device', label: 'Device', icon: <Smartphone size={13} /> },
  { id: 'system', label: 'System', icon: <HardDrive size={13} /> },
  { id: 'battery', label: 'Battery', icon: <Battery size={13} /> },
  { id: 'thermal', label: 'Thermal', icon: <Thermometer size={13} /> },
  { id: 'sensors', label: 'Sensors', icon: <Activity size={13} /> },
  { id: 'network', label: 'Network', icon: <Wifi size={13} /> },
];

export default function DeviceTab() {
  const { snap, net, load } = useDeviceInfo();
  const [tab, setTab] = useState<HardwareSubTab>('soc');

  return (
    <div className="fade-in" style={{ display: 'grid', gap: 16 }}>
      <PageHeader
        icon={<Cpu size={20} />}
        title="Hardware &amp; Device Info"
        subtitle="Informasi perangkat, sistem, baterai, thermal, sensor, dan jaringan secara detail."
        right={<div style={{ display:'flex', gap: 8, flexWrap:'wrap' }}>
          <button className="btn-ghost" onClick={() => { if (!snap) return; const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' }); const url = URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download='mandala-device-snapshot.json'; a.click(); URL.revokeObjectURL(url); }} style={{ padding: '8px 10px', display:'inline-flex', alignItems:'center', gap: 6 }}>Export</button>
          <button className="btn-ghost" onClick={load} style={{ padding: '8px 10px', display:'inline-flex', alignItems:'center', gap: 6 }}><RefreshCw size={14} /> Refresh</button>
        </div>}
      />
      <div className="card" style={{ padding: 14 }}>
        <div style={{ display: 'flex', gap: 7, overflowX: 'auto', paddingBottom: 2 }}>
          {subTabs.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)} className={`pill-tab ${tab === t.id ? 'active' : ''}`}>
              {t.icon} {t.label}
            </button>
          ))}
        </div>
      </div>

      {!snap ? (
        <div className="card" style={{ padding: 24 }}><EmptyState text="Membaca informasi perangkat..." /></div>
      ) : (
        <>
          <DeviceHealthCard snap={snap} />
          {tab === 'soc' && (
            <div style={{ display: 'grid', gap: 16 }}>
              <SectionCard title="Processor / SoC" icon={<Cpu size={16} color="var(--accent)" />}>
                <Row label="SoC Model" value={snap.cpuModel || '-'} />
                <Row label="Vendor" value={snap.cpuVendor || '-'} />
                <Row label="Cores" value={`${snap.cpuCores} Cores`} />
                <Row label="Architecture" value={snap.cpuArchitecture || '-'} />
                <Row label="Topology" value={snap.cpuTopology || '-'} />
                <Row label="Process" value={snap.cpuProcess || '-'} />
                <Row label="Revision" value={snap.cpuRevision || '-'} mono />
                <Row label="Frequency Range" value={`${snap.cpuMinFreq || '-'} - ${snap.cpuMaxFreq || '-'}`} mono />
                <Row label="Scaling Governor" value={snap.cpuGovernor || '-'} mono />
                <Row label="Supported ABIs" value={snap.supportedAbis?.join(', ') || '-'} mono />
              </SectionCard>

              <SectionCard title="GPU &amp; Rendering">
                <Row label="GPU Vendor" value={snap.gpuVendor || '-'} />
                <Row label="GPU Renderer" value={snap.gpuRenderer || '-'} />
                <Row label="GPU Load" value={snap.gpuLoad || '-'} mono />
              </SectionCard>

              {snap.cpuFreqs && snap.cpuFreqs.length > 0 && (
                <SectionCard title="Live CPU Core Clocks">
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
                    {snap.cpuFreqs.map((f, idx) => (
                      <div key={idx} className="card-soft" style={{ padding: 10, fontSize: 12, fontWeight: 700, fontFamily: 'ui-monospace, monospace' }}>
                        {f}
                      </div>
                    ))}
                  </div>
                </SectionCard>
              )}
            </div>
          )}

          {tab === 'device' && (
            <div style={{ display: 'grid', gap: 16 }}>
              <SectionCard title="Identitas Perangkat" icon={<Smartphone size={16} color="var(--accent)" />}>
                <Row label="Brand" value={snap.brand} />
                <Row label="Model" value={snap.model} />
                <Row label="Manufacturer" value={snap.manufacturer} />
                <Row label="Device" value={snap.device} />
                <Row label="Product" value={snap.product} />
                <Row label="Hardware" value={snap.hardware} />
                <Row label="Board" value={snap.board} />
              </SectionCard>

              <SectionCard title="Layar &amp; Memori">
                <Row label="Resolusi Layar" value={snap.screenResolution || '-'} mono />
                <Row label="Refresh Rate" value={snap.refreshRate || '-'} mono />
                <Row label="Density" value={snap.density || '-'} mono />
                <Row label="RAM Total / Tersedia" value={`${snap.totalRam} / ${snap.availRam}`} />
                <Row label="RAM Terpakai" value={snap.usedRam} />
                <Row label="Storage Total / Tersedia" value={`${snap.totalStorage} / ${snap.availStorage}`} />
                <Row label="Storage Terpakai" value={snap.usedStorage} />
              </SectionCard>
            </div>
          )}

          {tab === 'system' && (
            <SectionCard title="Sistem Operasi &amp; Keamanan" icon={<HardDrive size={16} color="var(--accent)" />}>
              <Row label="Android Version" value={`${snap.androidVersion} (API ${snap.sdkInt})`} />
              <Row label="Security Patch" value={snap.securityPatch} />
              <Row label="Build ID" value={snap.buildId} mono />
              <Row label="Kernel Version" value={snap.kernelVersion || '-'} mono />
              <Row label="Bootloader" value={snap.bootloader || '-'} mono />
              <Row label="Java VM" value={snap.javaVm || '-'} />
              <Row label="SELinux Status" value={snap.selinux || '-'} />
              <Row label="Root Access" value={snap.isRooted ? 'Terdeteksi' : 'Tidak (Aman)'} valueColor={snap.isRooted ? 'var(--bad)' : 'var(--good)'} />
              <Row label="Uptime" value={snap.uptime} mono />
            </SectionCard>
          )}

          {tab === 'battery' && (
            <SectionCard title="Status Baterai" icon={<Battery size={16} color="var(--good)" />}>
              <Row label="Level" value={`${snap.battery.level}%`} valueColor={snap.battery.level > 30 ? 'var(--good)' : 'var(--bad)'} />
              <Row label="Status" value={snap.battery.status} />
              <Row label="Sumber Daya" value={snap.battery.powerSource || (snap.battery.isCharging ? 'Charging' : 'Battery')} />
              <Row label="Kesehatan" value={snap.battery.health} />
              <Row label="Suhu" value={`${snap.battery.temperature.toFixed(1)} °C`} valueColor={snap.battery.temperature > 42 ? 'var(--bad)' : snap.battery.temperature > 36 ? 'var(--warn)' : 'var(--good)'} />
              <Row label="Tegangan" value={`${snap.battery.voltage} mV`} mono />
              <Row label="Teknologi" value={snap.battery.technology} />
            </SectionCard>
          )}

          {tab === 'thermal' && (
            <SectionCard title="Thermal Zones (Real-time)" icon={<Thermometer size={16} color="var(--warn)" />}>
              {snap.thermalZones.length === 0 ? (
                <EmptyState text="Data sensor thermal tersedia saat berjalan di perangkat Android." />
              ) : (
                snap.thermalZones.map((z, i) => {
                  const color = z.temp > 45 ? 'var(--bad)' : z.temp > 35 ? 'var(--warn)' : 'var(--good)';
                  return <Row key={`${z.name}-${i}`} label={z.name} value={`${z.temp.toFixed(1)} °C`} mono valueColor={color} />;
                })
              )}
            </SectionCard>
          )}

          {tab === 'sensors' && (
            <SectionCard title={`Daftar Sensor (${snap.sensors.length})`} icon={<Activity size={16} color="var(--accent)" />}>
              {snap.sensors.length === 0 ? (
                <EmptyState text="Daftar sensor perangkat tersedia saat berjalan di Android." />
              ) : (
                <div style={{ display: 'grid', gap: 6, maxHeight: 520, overflow: 'auto' }}>
                  {snap.sensors.map((sr, i) => (
                    <div key={`${sr.name}-${i}`} className="row-divider">
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>{sr.name}</div>
                        <div style={{ fontSize: 11, color: 'var(--muted2)' }}>{sr.vendor}</div>
                      </div>
                      <span className="chip">{sr.type}</span>
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>
          )}

          {tab === 'network' && (
            <SectionCard title="Runtime Jaringan" icon={<Wifi size={16} color="var(--accent)" />}>
              <Row label="Status Koneksi" value={net.online ? 'Online' : 'Offline'} valueColor={net.online ? 'var(--good)' : 'var(--bad)'} />
              <Row label="Tipe Efektif" value={String(net.type).toUpperCase()} />
              <Row label="Estimasi Downlink" value={net.downlink ? `${net.downlink} Mbps` : '-'} mono />
              <Row label="Estimasi RTT" value={net.rtt ? `${net.rtt} ms` : '-'} mono />
            </SectionCard>
          )}
        </>
      )}
    </div>
  );
}
