import { Radio, RefreshCw, Settings, Zap } from 'lucide-react';
import { SectionCard } from './ui';
import * as bridge from '../lib/bridge';

interface Props {
  mode: string;
  loading: boolean;
  onRefresh: () => void;
}

export default function ForceNetworkCard({ mode, loading, onRefresh }: Props) {
  return (
    <SectionCard
      title="Force Network / Radio Info"
      icon={<Zap size={16} />}
      right={<button className="btn-ghost" onClick={onRefresh} style={{ padding: '8px 10px' }}><RefreshCw size={14} className={loading ? 'spin' : ''} /></button>}
    >
      <p style={{ marginTop: 0, color: '#9fb4d6', lineHeight: 1.75, fontSize: 14 }}>
        Kunci jaringan ke mode <b style={{ color: '#e8f0ff' }}>LTE Only (4G)</b> atau <b style={{ color: '#e8f0ff' }}>NR Only (5G)</b> untuk koneksi yang lebih stabil pada kondisi sinyal tertentu.
        Gunakan menu tersembunyi Radio Info / Phone Info bawaan Android.
      </p>
      <div className="card-soft" style={{ padding: 14, marginBottom: 14 }}>
        <div style={{ fontSize: 11, fontWeight: 800, color: '#93c5fd', letterSpacing: .6, textTransform: 'uppercase', marginBottom: 8 }}>Preferred Network Mode Saat Ini</div>
        <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 13, color: '#dbeafe', lineHeight: 1.7 }}>{mode}</pre>
      </div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button className="btn-primary" onClick={() => bridge.openRadioInfo()} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><Radio size={16} /> Buka Radio Info / Phone Info</button>
        <button className="btn-ghost" onClick={() => bridge.openNetworkSettings()} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><Settings size={16} /> Pengaturan Jaringan</button>
        <button className="btn-ghost" onClick={() => bridge.openAppSettings()} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><Settings size={16} /> Pengaturan Aplikasi</button>
      </div>
    </SectionCard>
  );
}
