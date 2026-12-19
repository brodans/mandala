import { Globe } from 'lucide-react';
import { SectionCard, Metric, InfoNote } from './ui';

interface Props {
  net: { online: boolean; type: string; downlink: number; rtt: number };
}

export default function NetworkRuntimeCard({ net }: Props) {
  return (
    <SectionCard title="Konektivitas (Web/Runtime)" icon={<Globe size={16} />}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 12 }}>
        <Metric label="Status" value={net.online ? 'Online' : 'Offline'} sub={navigator.onLine ? 'Terhubung' : 'Terputus'} tone={net.online ? '#22c55e' : '#ef4444'} />
        <Metric label="Tipe Efektif" value={String(net.type).toUpperCase()} sub="Navigator connection" />
        <Metric label="Downlink (estimasi)" value={net.downlink ? `${net.downlink} Mbps` : '-'} sub="Browser estimate" />
        <Metric label="RTT (estimasi)" value={net.rtt ? `${net.rtt} ms` : '-'} sub="Browser estimate" />
      </div>
      <InfoNote>
        Info seluler (operator, dBm, cell ID) ditampilkan di tab <b>Sinyal</b>. Tab ini menampilkan info konektivitas runtime/browser.
      </InfoNote>
    </SectionCard>
  );
}
