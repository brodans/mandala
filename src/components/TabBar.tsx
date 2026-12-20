import { useEffect, useState } from 'react';
import type { TabId } from '../types';
import { cn } from '../lib/format';
import { Camera, Cpu, Gauge, Grid2X2, MapPin, Phone, RefreshCw, ScrollText, Send, Shield, ShieldCheck, Signal, X, Zap } from 'lucide-react';

interface Props {
  active: TabId;
  onChange: (tab: TabId) => void;
}

const primaryTabs: { id: TabId; label: string; icon: React.ReactNode }[] = [
  { id: 'signal', label: 'Sinyal', icon: <Signal size={19} /> },
  { id: 'speed', label: 'Speed', icon: <Gauge size={19} /> },
  { id: 'firewall', label: 'Firewall', icon: <Shield size={19} /> },
  { id: 'device', label: 'Device', icon: <Cpu size={19} /> },
];

const moreTabs: { id: TabId; label: string; icon: React.ReactNode }[] = [
  { id: 'force', label: 'Force', icon: <Zap size={19} /> },
  { id: 'call', label: 'Call Screening', icon: <Phone size={19} /> },
  { id: 'redial', label: 'Redialer', icon: <RefreshCw size={19} /> },
  { id: 'vpn', label: 'VPN', icon: <ShieldCheck size={19} /> },
  { id: 'location', label: 'Lokasi', icon: <MapPin size={19} /> },
  { id: 'camera', label: 'Kamera', icon: <Camera size={19} /> },
  { id: 'logs', label: 'Logs', icon: <ScrollText size={19} /> },
  { id: 'send', label: 'Mandala Send', icon: <Send size={19} /> },
];

export default function TabBar({ active, onChange }: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const moreActive = moreTabs.some((tab) => tab.id === active);

  useEffect(() => {
    if (!menuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [menuOpen]);

  const selectTab = (tab: TabId) => {
    onChange(tab);
    setMenuOpen(false);
  };

  return (
    <>
      {menuOpen && (
        <div className="tab-sheet-backdrop" onClick={() => setMenuOpen(false)}>
          <section
            className="tab-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Semua menu"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="tab-sheet-heading">
              <div>
                <div className="tab-sheet-kicker">MANDALA NET</div>
                <h2>Semua menu</h2>
              </div>
              <button className="icon-button" onClick={() => setMenuOpen(false)} aria-label="Tutup semua menu">
                <X size={20} />
              </button>
            </div>
            <div className="tab-sheet-grid">
              {moreTabs.map((tab) => (
                <button
                  key={tab.id}
                  className={cn('tab-sheet-item', active === tab.id && 'active')}
                  onClick={() => selectTab(tab.id)}
                  aria-current={active === tab.id ? 'page' : undefined}
                >
                  <span className="tab-sheet-icon">{tab.icon}</span>
                  <span>{tab.label}</span>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}

      <div className="bottom-nav-wrap">
      <nav className="bottom-nav" aria-label="Navigasi Utama">
        {primaryTabs.map((t) => (
          <button
            key={t.id}
            className={cn('tab-btn', active === t.id && 'active')}
            onClick={() => selectTab(t.id)}
            aria-current={active === t.id ? 'page' : undefined}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
        <button
          className={cn('tab-btn', 'tab-btn-more', (moreActive || menuOpen) && 'active')}
          onClick={() => setMenuOpen((open) => !open)}
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          aria-current={moreActive ? 'page' : undefined}
        >
          <Grid2X2 size={19} />
          <span>Lainnya</span>
        </button>
      </nav>
      </div>
    </>
  );
}
