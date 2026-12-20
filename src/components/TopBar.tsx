import { Moon, Search, Settings, Sun } from 'lucide-react';

interface Props {
  amoled: boolean;
  onToggleTheme: () => void;
  onOpenDetail: () => void;
  onOpenSettings: () => void;
  onOpenSearch: () => void;
}

export default function TopBar({ amoled, onToggleTheme, onOpenDetail, onOpenSettings, onOpenSearch }: Props) {
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <button className="topbar-brand" onClick={onOpenDetail} title="Tentang & Panduan MANDALA">
          <span className="topbar-mark">
            <img src="/mandala.png" alt="" />
          </span>
          <span className="topbar-wordmark">
            <span className="topbar-name">MANDALA</span>
            <span className="topbar-subtitle">NETWORK INTELLIGENCE</span>
          </span>
        </button>

        <div className="topbar-actions">
          <button className="icon-button" onClick={onOpenSearch} title="Cari Menu (Ctrl+K)" aria-label="Cari Menu">
            <Search size={18} />
          </button>
          <button className="icon-button" onClick={onOpenSettings} title="Pengaturan & Diagnostik" aria-label="Pengaturan & Diagnostik">
            <Settings size={18} />
          </button>
          <button
            className="icon-button theme-toggle"
            onClick={onToggleTheme}
            data-theme-state={amoled ? 'amoled' : 'light'}
            title={amoled ? 'Beralih ke Mode Terang' : 'Beralih ke Mode AMOLED Gelap'}
            aria-label="Toggle Theme"
          >
            {amoled ? <Sun size={19} /> : <Moon size={19} />}
          </button>
        </div>
      </div>
    </header>
  );
}
