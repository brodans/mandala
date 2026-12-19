import { Cpu } from 'lucide-react';
import { SectionCard, Metric } from './ui';
import { getRuntimeInfo } from '../lib/appMeta';

export default function RuntimeInfoCard() {
  const rt = getRuntimeInfo();
  return (
    <SectionCard title="Runtime Info" icon={<Cpu size={16} />}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 12 }}>
        <Metric label="Online" value={rt.online ? 'Ya' : 'Tidak'} sub={rt.platform} tone={rt.online ? '#22c55e' : '#ef4444'} />
        <Metric label="Bahasa" value={<span style={{ fontSize: 14 }}>{rt.language}</span>} sub={rt.languages} />
        <Metric label="CPU / Memory" value={`${rt.cores} cores`} sub={rt.memory} />
        <Metric label="Secure Context" value={rt.secureContext ? 'Ya' : 'Tidak'} sub={rt.secureContext ? 'HTTPS/localhost' : 'Non-secure'} tone={rt.secureContext ? '#22c55e' : '#f59e0b'} />
      </div>
      <div style={{ marginTop: 14, padding: 12, borderRadius: 12, background: '#09142a', border: '1px solid #1d2f52', color: 'var(--muted)', fontSize: 12, lineHeight: 1.7, wordBreak: 'break-word' }}>
        <b style={{ color: 'var(--text)' }}>User Agent:</b> {rt.userAgent}
      </div>
    </SectionCard>
  );
}
