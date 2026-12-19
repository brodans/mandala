import { Smartphone } from 'lucide-react';
import { dbmLevel } from '../lib/format';
import { SectionCard, Metric, Chip } from './ui';

export interface SimCardProps {
  title: string;
  carrier: string;
  dbm: number;
  net: string;
  band: string;
  freq: string;
  cid: number;
  pci: number;
  enb: number;
  lac: number;
  mcc: string;
  mnc: string;
  arfcn: number;
}

export default function SimCard(props: SimCardProps) {
  const active = props.carrier && props.carrier !== 'No SIM / Inactive';
  const c = dbmLevel(props.dbm).color;
  return (
    <SectionCard
      title={props.title}
      icon={<Smartphone size={16} />}
      right={<Chip tone={active ? '#22c55e' : '#94a3b8'}>{active ? 'Aktif/Detected' : 'Tidak Aktif'}</Chip>}
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 10 }}>
        <Metric label="Carrier" value={<span style={{ fontSize: 15 }}>{props.carrier}</span>} sub={props.net} />
        <Metric label="Signal" value={`${props.dbm} dBm`} sub={dbmLevel(props.dbm).label} tone={c} />
        <Metric label="Band" value={props.band} sub={props.freq} />
        <Metric label="MCC/MNC" value={`${props.mcc} / ${props.mnc}`} sub={`ARFCN ${props.arfcn}`} />
        <Metric label="CID / eNB" value={`${props.cid}`} sub={`eNB ${props.enb}`} />
        <Metric label="LAC/TAC / PCI" value={`${props.lac}`} sub={`PCI ${props.pci}`} />
      </div>
    </SectionCard>
  );
}
