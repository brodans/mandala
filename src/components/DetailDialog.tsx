import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { DeviceSnapshot } from '../types';
import * as bridge from '../lib/bridge';
import { Row } from './ui';

interface Props {
  initialSection?: number;
  onClose: () => void;
}

const SECTIONS = ['Panduan Sinyal', 'Kunci Jaringan', 'Privasi VPN', 'Info Sistem'] as const;

export default function DetailDialog({ initialSection = 0, onClose }: Props) {
  const [section, setSection] = useState(initialSection);
  const [snap, setSnap] = useState<DeviceSnapshot | null>(null);

  useEffect(() => {
    bridge.getDeviceSnapshot().then(setSnap).catch(() => {});
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.68)',
        backdropFilter: 'blur(6px)',
        zIndex: 100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
      onClick={onClose}
    >
      <div
        className="card fade-in"
        style={{
          width: 'min(540px, 100%)',
          maxHeight: '88vh',
          overflow: 'auto',
          padding: 20,
          borderColor: 'color-mix(in srgb, var(--accent) 50%, transparent)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems:'center', justifyContent: 'space-between', gap: 10, marginBottom: 12 }}>
          <div>
            <div style={{ fontSize: 18, fontWeight: 900, color:'var(--text)' }}>Tentang & Panduan</div>
            <div style={{ fontSize: 12, color:'var(--muted)', marginTop: 3 }}>Info aplikasi, panduan fitur, dan detail sistem.</div>
          </div>
          <button className="btn-ghost" onClick={onClose} style={{ padding: 7 }} aria-label="Tutup">
            <X size={17} />
          </button>
        </div>

        {/* Glowing Developer Badge — exact Kotlin MandalaDetailDialog parity */}
        <div
          style={{
            background: 'linear-gradient(135deg, #031634, #010a15)',
            border: '1px solid rgba(0, 229, 255, 0.35)',
            borderRadius: 20,
            padding: 18,
            textAlign: 'center',
            marginBottom: 16,
          }}
        >
          <div
            style={{
              width: 72,
              height: 72,
              margin: '0 auto 10px',
              borderRadius: '50%',
              background: 'radial-gradient(circle, rgba(0,229,255,0.28), transparent 70%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <img
              src="/basith.jpg"
              alt="Developer Profile"
              style={{
                width: 56,
                height: 56,
                borderRadius: '50%',
                objectFit: 'cover',
                border: '1.5px solid #00e5ff',
              }}
              onError={(e) => { (e.target as HTMLImageElement).src = '/mandala.png'; }}
            />
          </div>
          <div style={{ fontSize: 9, fontWeight: 900, letterSpacing: 2.2, color: '#00e5ff' }}>DEVELOPER</div>
          <div
            style={{
              fontSize: 18,
              fontWeight: 900,
              color: '#ffffff',
              marginTop: 4,
              textShadow: '0 2px 10px rgba(0, 229, 255, 0.45)',
            }}
          >
            Ahmad Abdul Basith, S.Tr.I.P.
          </div>
          <div style={{ fontSize: 11.5, color: '#90a4ae', marginTop: 3 }}>
            Spesialis Arsitektur Keamanan &amp; Jaringan
          </div>
        </div>

        {/* Navigation pills */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 6, marginBottom: 14 }}>
          {SECTIONS.map((label, idx) => (
            <button
              key={label}
              onClick={() => setSection(idx)}
              className={`pill-tab ${section === idx ? 'active' : ''}`}
              style={{ justifyContent: 'center', padding: '9px 10px' }}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Section body */}
        <div className="card-soft" style={{ padding: 16 }}>
          {section === 0 && (
            <div style={{ display: 'grid', gap: 8 }}>
              <div style={{ fontWeight: 800, fontSize: 13.5, marginBottom: 4 }}>Standar Kualitas Sinyal (dBm)</div>
              {[
                ['> -80 dBm', 'Sangat Baik (Ideal Streaming/Game)', 'var(--good)'],
                ['-80 s/d -95 dBm', 'Baik (Stabil & Lancar)', '#84cc16'],
                ['-96 s/d -105 dBm', 'Sedang (Rawan Fluktuasi)', 'var(--warn)'],
                ['-106 s/d -115 dBm', 'Buruk (Kecepatan Turun)', '#f97316'],
                ['< -115 dBm', 'Sangat Buruk / No Service', 'var(--bad)'],
              ].map(([range, desc, color]) => (
                <div key={range} className="row-divider">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ width: 9, height: 9, borderRadius: '50%', background: color, flexShrink: 0 }} />
                    <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text)' }}>{desc}</span>
                  </div>
                  <span style={{ fontSize: 11.5, fontFamily: 'ui-monospace, monospace', color: 'var(--muted)', whiteSpace: 'nowrap' }}>{range}</span>
                </div>
              ))}
            </div>
          )}

          {section === 1 && (
            <div style={{ display: 'grid', gap: 10, fontSize: 12.5, lineHeight: 1.7, color: 'var(--muted)' }}>
              <div><b style={{ color: 'var(--text)' }}>1. Buka Menu Rahasia (Radio Info):</b> Gunakan tab Force untuk membuka menu diagnostik telephony (*#*#4636#*#*) secara langsung.</div>
              <div><b style={{ color: 'var(--text)' }}>2. Pilih Mode LTE/NR Only:</b> Kunci sinyal agar tidak turun ke 3G/2G saat sinyal lemah di daerah padat.</div>
              <div><b style={{ color: 'var(--text)' }}>3. Catatan Panggilan/SMS:</b> Jika operator belum mendukung VoLTE, kembalikan ke mode Auto agar panggilan suara tetap masuk.</div>
            </div>
          )}

          {section === 2 && (
            <div style={{ display: 'grid', gap: 10, fontSize: 12.5, lineHeight: 1.7, color: 'var(--muted)' }}>
              <div><b style={{ color: 'var(--text)' }}>Zero-Trust Lokal:</b> Firewall MANDALA menggunakan Android VpnService secara 100% lokal di perangkat tanpa mengirim data ke server pihak ketiga mana pun.</div>
              <div><b style={{ color: 'var(--text)' }}>Blokir Per Aplikasi:</b> Atur akses Wi-Fi dan Seluler secara terpisah untuk menghemat kuota dan meningkatkan fokus/keamanan.</div>
              <div><b style={{ color: 'var(--text)' }}>Global Kill Switch:</b> Putus seluruh lalu lintas internet perangkat dalam satu klik saat kondisi darurat.</div>
            </div>
          )}

          {section === 3 && (
            <div>
              <Row label="Aplikasi" value="MANDALA Net v1.0.0 (Tauri)" />
              <Row label="Perangkat" value={snap ? `${snap.brand} ${snap.model}` : '-'} />
              <Row label="OS / Android" value={snap ? `${snap.androidVersion} (SDK ${snap.sdkInt})` : '-'} />
              <Row label="Security Patch" value={snap?.securityPatch || '-'} />
              <Row label="Arsitektur CPU" value={snap?.supportedAbis?.join(', ') || '-'} mono />
              <Row label="Hardware / Board" value={snap ? `${snap.hardware} / ${snap.board}` : '-'} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
