import type { TabId } from '../types';
import { cn } from '../lib/format';
import { Camera, Cpu, Gauge, Globe2, MapPin, Phone, RefreshCw, ScrollText, Send, Shield, Signal, Wrench, Zap, ShieldCheck } from 'lucide-react';

interface Props {
  active: TabId;
  onChange: (tab: TabId) => void;
}

const tabs: { id: TabId; label: string; icon: React.ReactNode }[] = [
  { id: 'signal', label: 'Sinyal', icon: <Signal size={19} /> },
  { id: 'force', label: 'Force', icon: <Zap size={19} /> },
  { id: 'call', label: 'Call', icon: <Phone size={19} /> },
  { id: 'redial', label: 'Redial', icon: <RefreshCw size={19} /> },
  { id: 'speed', label: 'Speed', icon: <Gauge size={19} /> },
  { id: 'vpn', label: 'VPN', icon: <ShieldCheck size={19} /> },
  { id: 'firewall', label: 'Firewall', icon: <Shield size={19} /> },
  { id: 'device', label: 'Device', icon: <Cpu size={19} /> },
  { id: 'tools', label: 'Tools', icon: <Wrench size={19} /> },
  { id: 'mandalapair', label: 'Mandala Pair', icon: <Send size={19} /> },
  { id: 'location', label: 'Lokasi', icon: <MapPin size={19} /> },
  { id: 'camera', label: 'Kamera', icon: <Camera size={19} /> },
  { id: 'proxy', label: 'ProxyPin', icon: <Globe2 size={19} /> },
  { id: 'logs', label: 'Logs', icon: <ScrollText size={19} /> },
];

export default function TabBar({ active, onChange }: Props) {
  return (
    <div className="bottom-nav-wrap">
      <nav className="bottom-nav" aria-label="Navigasi Utama">
        {tabs.map((t) => (
          <button
            key={t.id}
            className={cn('tab-btn', active === t.id && 'active')}
            onClick={() => onChange(t.id)}
            aria-current={active === t.id ? 'page' : undefined}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
