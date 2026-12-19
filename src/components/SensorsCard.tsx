import { Thermometer } from 'lucide-react';
import type { DeviceSnapshot } from '../types';
import { SectionCard, Metric } from './ui';
import * as bridge from '../lib/bridge';

export default function SensorsCard({ s }: { s: DeviceSnapshot | null }) {
  return (
    <SectionCard title="Sensor & Thermal" icon={<Thermometer size={16} />}>
      {(!s?.sensors?.length && !s?.thermalZones?.length) ? (
        <div style={{ padding: 16, color: '#8ea3c0', fontSize: 13, lineHeight: 1.7 }}>
          Data sensor/thermal detail tersedia di build Android native.
          <div style={{ marginTop: 10, display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 10 }}>
            <Metric label="Platform" value={bridge.isNativeAndroid() ? 'Android' : (bridge.isTauri() ? 'Tauri Desktop' : 'Web')} sub={navigator.platform} />
            <Metric label="User Agent" value={<span style={{ fontSize: 11, wordBreak: 'break-word' }}>{navigator.userAgent.slice(0, 60)}...</span>} sub="Browser runtime" />
          </div>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 14 }}>
          {s?.thermalZones && s.thermalZones.length > 0 && (
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#9fb4d6', marginBottom: 8 }}>Thermal Zones</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 8 }}>
                {s.thermalZones.slice(0, 12).map((z, i) => <Metric key={i} label={z.name || `Zone ${i}`} value={`${z.temp}°C`} sub={z.temp > 45 ? 'Hangat' : 'Normal'} tone={z.temp > 45 ? '#f59e0b' : '#22c55e'} />)}
              </div>
            </div>
          )}
          {s?.sensors && s.sensors.length > 0 && (
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#9fb4d6', marginBottom: 8 }}>Sensors ({s.sensors.length})</div>
              <div style={{ display: 'grid', gap: 8, maxHeight: 360, overflow: 'auto' }}>
                {s.sensors.map((sn, i) => (
                  <div key={i} className="card-soft" style={{ padding: 10 }}>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>{sn.name}</div>
                    <div style={{ fontSize: 11, color: '#8ea3c0', marginTop: 3 }}>{sn.vendor} · {sn.type} · range {sn.maxRange} · res {sn.resolution}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </SectionCard>
  );
}
