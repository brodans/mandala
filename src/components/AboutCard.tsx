import { Info } from 'lucide-react';
import { SectionCard, Metric } from './ui';
import { APP_META, getRuntimeInfo } from '../lib/appMeta';

export default function AboutCard() {
  const rt = getRuntimeInfo();
  return (
    <SectionCard title="Tentang Aplikasi" icon={<Info size={16} />}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 12 }}>
        <Metric label="Aplikasi" value={APP_META.name} sub={APP_META.description} />
        <Metric label="Versi" value={APP_META.version} sub={APP_META.stack} />
        <Metric label="Platform" value={APP_META.platform} sub={rt.tauri ? 'Tauri runtime aktif' : 'Web runtime'} />
        <Metric label="Bridge Android" value={rt.androidBridge ? 'Aktif' : 'Tidak aktif'} sub={rt.androidBridge ? 'window.AndroidMandala tersedia' : 'Mode web/desktop'} tone={rt.androidBridge ? '#22c55e' : '#94a3b8'} />
      </div>
      <div style={{ marginTop: 14 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)', marginBottom: 8 }}>Menu / Fitur</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {APP_META.features.map((f) => <span key={f} className="chip" style={{ whiteSpace: 'normal' }}>{f}</span>)}
        </div>
      </div>
    </SectionCard>
  );
}
