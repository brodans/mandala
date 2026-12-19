import { useEffect, useMemo, useRef, useState } from 'react';
import type { TabId } from '../types';
import {
  Camera,
  Cpu,
  Gauge,
  Globe2,
  MapPin,
  Moon,
  Phone,
  RefreshCw,
  ScrollText,
  Search,
  Send,
  Settings,
  Shield,
  ShieldCheck,
  Signal,
  Sun,
  Wrench,
  Zap,
  type LucideIcon,
} from 'lucide-react';

interface Destination {
  id: TabId;
  label: string;
  description: string;
  keywords: string;
  icon: LucideIcon;
}

const DESTINATIONS: Destination[] = [
  { id: 'signal', label: 'Sinyal & Dashboard', description: 'Monitor sinyal, Wi‑Fi Analyzer, seluler & jaringan', keywords: 'signal sinyal wifi analyzer seluler tower dashboard monitor audit keamanan handshake wps evil twin recovery fluxion', icon: Signal },
  { id: 'force', label: 'Force Network', description: 'Paksa mode jaringan, band, dan pengaturan radio', keywords: 'force network 4g 5g lte wcdma band radio', icon: Zap },
  { id: 'call', label: 'Call Screening', description: 'Blokir panggilan dan whitelist kontak', keywords: 'call panggilan telepon blokir spam screening', icon: Phone },
  { id: 'redial', label: 'Auto Redial', description: 'Panggilan ulang otomatis dengan jeda & batas', keywords: 'redial panggil ulang otomatis repeat call', icon: RefreshCw },
  { id: 'speed', label: 'Speed Test', description: 'Uji kecepatan internet, ping, jitter, packet loss', keywords: 'speed test kecepatan internet download upload ping', icon: Gauge },
  { id: 'vpn', label: 'VPN Manager', description: 'Impor profil OpenVPN dan kelola koneksi VPN', keywords: 'vpn openvpn ovpn tunnel server profil', icon: ShieldCheck },
  { id: 'firewall', label: 'Firewall', description: 'Atur blokir aplikasi per Wi‑Fi/Data & kill switch', keywords: 'firewall blokir aplikasi wifi data kill switch', icon: Shield },
  { id: 'device', label: 'Perangkat & Sensor', description: 'Info perangkat, baterai, sensor, dan runtime', keywords: 'device perangkat baterai sensor info sistem', icon: Cpu },
  { id: 'tools', label: 'Tools Jaringan', description: 'Ping, subnet, DNS benchmark, port reference, dll.', keywords: 'tools jaringan ping subnet dns port calculator', icon: Wrench },
  { id: 'mandalapair', label: 'Mandala Pair Kirim File', description: 'Kirim file antar perangkat via QR/link, WebRTC P2P lokal.', keywords: 'mandala-pair kirim file share transfer qr code wifi hotspot lan webrtc', icon: Send },
  { id: 'location', label: 'Lokasi Palsu (Mock GPS)', description: 'Mock location, rute perjalanan, dan simulasi gerak', keywords: 'lokasi mock gps location palsu rute map', icon: MapPin },
  { id: 'camera', label: 'Kamera Watermark', description: 'Kamera watermark dengan logo, judul, alamat, koordinat', keywords: 'kamera camera watermark foto logo alamat koordinat', icon: Camera },
  { id: 'proxy', label: 'ProxyPin Toolbox', description: 'Proxy config, request composer, encode, JSON, JWT, dll.', keywords: 'proxy pin proxypin request curl json jwt regex diff', icon: Globe2 },
  { id: 'logs', label: 'Log Aktivitas', description: 'Riwayat aktivitas dan log aplikasi', keywords: 'log logs aktivitas riwayat', icon: ScrollText },
];

interface Props {
  open: boolean;
  onClose: () => void;
  onSelectTab: (tab: TabId) => void;
  onOpenSettings: () => void;
  amoled: boolean;
  onToggleTheme: () => void;
}

type Entry =
  | { kind: 'tab'; key: string; label: string; description: string; icon: LucideIcon; run: () => void }
  | { kind: 'action'; key: string; label: string; description: string; icon: LucideIcon; run: () => void };

export default function CommandPalette({ open, onClose, onSelectTab, onOpenSettings, amoled, onToggleTheme }: Props) {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIdx(0);
    const t = setTimeout(() => inputRef.current?.focus(), 60);
    return () => clearTimeout(t);
  }, [open]);

  const entries = useMemo<Entry[]>(() => {
    const tabs: Entry[] = DESTINATIONS.map((d) => ({
      kind: 'tab',
      key: `tab:${d.id}`,
      label: d.label,
      description: d.description,
      icon: d.icon,
      run: () => onSelectTab(d.id),
    }));
    const keywordsById = new Map(DESTINATIONS.map((d) => [d.id, d.keywords]));
    const actions: Entry[] = [
      {
        kind: 'action',
        key: 'action:settings',
        label: 'Buka Pengaturan & Diagnostik',
        description: 'Preferensi aplikasi, izin, dan alat diagnostik',
        icon: Settings,
        run: onOpenSettings,
      },
      {
        kind: 'action',
        key: 'action:theme',
        label: amoled ? 'Beralih ke Mode Terang' : 'Beralih ke Mode AMOLED Gelap',
        description: 'Ubah tema tampilan aplikasi',
        icon: amoled ? Sun : Moon,
        run: onToggleTheme,
      },
    ];
    const q = query.trim().toLowerCase();
    const all = [...tabs, ...actions];
    if (!q) return all;
    const tokens = q.split(/\s+/).filter(Boolean);
    return all.filter((e) => {
      const tabId = e.kind === 'tab' ? e.key.slice(4) : '';
      const hay = `${e.label} ${e.description} ${keywordsById.get(tabId as TabId) || ''}`.toLowerCase();
      return tokens.every((tk) => hay.includes(tk));
    });
  }, [query, amoled, onSelectTab, onOpenSettings, onToggleTheme]);

  useEffect(() => {
    if (activeIdx >= entries.length) setActiveIdx(Math.max(0, entries.length - 1));
  }, [entries.length, activeIdx]);

  useEffect(() => {
    if (!open) return;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-idx="${activeIdx}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIdx, open]);

  if (!open) return null;

  const execute = (entry: Entry | undefined) => {
    if (!entry) return;
    entry.run();
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pencarian Cepat Menu"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 120,
        background: 'rgba(0,0,0,0.55)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        padding: 'clamp(12px, 6vh, 72px) 12px 12px',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="card"
        style={{
          width: 'min(620px, 100%)',
          maxHeight: '78vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: '0 24px 60px rgba(0,0,0,0.45)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px', borderBottom: '1px solid var(--border-subtle)' }}>
          <Search size={18} color="var(--accent)" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => { setQuery(e.target.value); setActiveIdx(0); }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') { e.preventDefault(); onClose(); }
              else if (e.key === 'ArrowDown') { e.preventDefault(); setActiveIdx((i) => Math.min(entries.length - 1, i + 1)); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setActiveIdx((i) => Math.max(0, i - 1)); }
              else if (e.key === 'Enter') { e.preventDefault(); execute(entries[activeIdx]); }
            }}
            placeholder="Cari menu, fitur, atau aksi… (mis. wifi, vpn, kamera)"
            style={{
              flex: 1,
              minWidth: 0,
              background: 'transparent',
              border: 'none',
              outline: 'none',
              color: 'var(--text)',
              fontSize: 15,
              fontWeight: 600,
            }}
          />
          <kbd style={{ fontSize: 10, color: 'var(--muted)', border: '1px solid var(--border-subtle)', borderRadius: 6, padding: '2px 6px', fontFamily: 'var(--mono)' }}>Esc</kbd>
        </div>

        <div ref={listRef} style={{ overflowY: 'auto', padding: 8, display: 'grid', gap: 4 }}>
          {entries.length === 0 ? (
            <div style={{ padding: 20, textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>
              Tidak ada hasil untuk “{query}”.
            </div>
          ) : entries.map((entry, idx) => {
            const Icon = entry.icon;
            const active = idx === activeIdx;
            return (
              <button
                key={entry.key}
                data-idx={idx}
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => execute(entry)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  textAlign: 'left',
                  padding: '10px 12px',
                  borderRadius: 12,
                  background: active ? 'color-mix(in srgb, var(--accent) 14%, transparent)' : 'transparent',
                  border: `1px solid ${active ? 'color-mix(in srgb, var(--accent) 35%, transparent)' : 'transparent'}`,
                  cursor: 'pointer',
                  width: '100%',
                }}
              >
                <div style={{
                  width: 36, height: 36, borderRadius: 10, flexShrink: 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: active ? 'color-mix(in srgb, var(--accent) 20%, transparent)' : 'var(--surface-2, rgba(255,255,255,0.04))',
                  color: 'var(--accent)',
                  border: '1px solid var(--border-subtle)',
                }}>
                  <Icon size={18} />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 800, color: 'var(--text)', lineHeight: 1.3 }}>{entry.label}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2, lineHeight: 1.4 }}>{entry.description}</div>
                </div>
                <span style={{ fontSize: 10, color: 'var(--muted)', border: '1px solid var(--border-subtle)', borderRadius: 6, padding: '2px 6px', flexShrink: 0 }}>
                  {entry.kind === 'tab' ? 'Menu' : 'Aksi'}
                </span>
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', gap: 12, padding: '8px 14px', borderTop: '1px solid var(--border-subtle)', fontSize: 10.5, color: 'var(--muted)', flexWrap: 'wrap' }}>
          <span>↑↓ navigasi</span>
          <span>Enter buka</span>
          <span>Esc tutup</span>
          <span style={{ marginLeft: 'auto' }}>{entries.length} hasil</span>
        </div>
      </div>
    </div>
  );
}
