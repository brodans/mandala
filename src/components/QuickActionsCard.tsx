import { Settings, Shield, Radio, Gauge } from 'lucide-react';
import { SectionCard } from './ui';
import * as bridge from '../lib/bridge';

interface Props {
  onGoSpeed: () => void;
  onGoFirewall: () => void;
  onGoForce: () => void;
}

export default function QuickActionsCard({ onGoSpeed, onGoFirewall, onGoForce }: Props) {
  const actions = [
    { label: 'Speed Test', desc: 'Ukur kecepatan jaringan', icon: <Gauge size={16} />, onClick: onGoSpeed },
    { label: 'Firewall', desc: 'Atur blokir aplikasi', icon: <Shield size={16} />, onClick: onGoFirewall },
    { label: 'Force Network', desc: 'Buka Radio Info / mode jaringan', icon: <Radio size={16} />, onClick: onGoForce },
    { label: 'Pengaturan App', desc: 'Izin dan pengaturan sistem', icon: <Settings size={16} />, onClick: () => bridge.openAppSettings() },
  ];

  return (
    <SectionCard title="Aksi Cepat" icon={<Settings size={16} />}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
        {actions.map((a) => (
          <button key={a.label} className="card-soft" style={{ padding: 14, textAlign: 'left', cursor: 'pointer' }} onClick={a.onClick}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6, color: '#7dd3fc' }}>{a.icon}<span style={{ fontWeight: 800, color: '#e8f0ff' }}>{a.label}</span></div>
            <div style={{ fontSize: 12, color: '#8ea3c0', lineHeight: 1.6 }}>{a.desc}</div>
          </button>
        ))}
      </div>
    </SectionCard>
  );
}
