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
    <header
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 30,
        padding: '10px 14px',
        paddingTop: 'calc(10px + env(safe-area-inset-top))',
        background: 'var(--bg)',
        borderBottom: '1px solid color-mix(in srgb, var(--accent) 22%, transparent)',
        transition: 'background-color 0.3s ease',
      }}
    >
      <div
        style={{
          maxWidth: 960,
          margin: '0 auto',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
        }}
      >
        <button
          onClick={onOpenDetail}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 11,
            textAlign: 'left',
            padding: '4px 6px',
            borderRadius: 12,
            minWidth: 0,
            flex: 1,
            overflow: 'hidden',
          }}
          title="Tentang & Panduan MANDALA"
        >
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              background: 'var(--surface)',
              border: '1px solid color-mix(in srgb, var(--accent) 30%, transparent)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              flexShrink: 0,
            }}
          >
            <img src="/mandala.png" alt="MANDALA" style={{ width: 28, height: 28, objectFit: 'contain' }} />
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontWeight: 900, fontSize: 18, letterSpacing: 0.5, lineHeight: 1.1, color: 'var(--text)' }}>
              MANDALA
            </div>
            <div className="topbar-subtitle"
              style={{
                fontSize: 8.5,
                fontWeight: 700,
                letterSpacing: 0.45,
                color: 'var(--muted)',
                marginTop: 2,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              MOBILE ADVANCED NETWORK DEVICE AND LOCAL ACCESS
            </div>
          </div>
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          <button
            onClick={onOpenSearch}
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--accent)',
              background: 'color-mix(in srgb, var(--accent) 10%, transparent)',
            }}
            title="Cari Menu (Ctrl+K)"
            aria-label="Cari Menu"
          >
            <Search size={18} />
          </button>
          <button
            onClick={onOpenSettings}
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--accent)',
              background: 'color-mix(in srgb, var(--accent) 10%, transparent)',
            }}
            title="Pengaturan & Diagnostik"
            aria-label="Pengaturan & Diagnostik"
          >
            <Settings size={18} />
          </button>
          <button
            onClick={onToggleTheme}
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--accent)',
              background: 'color-mix(in srgb, var(--accent) 10%, transparent)',
              transition: 'transform 0.45s cubic-bezier(0.34, 1.56, 0.64, 1)',
              transform: amoled ? 'rotate(360deg)' : 'rotate(0deg)',
            }}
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
