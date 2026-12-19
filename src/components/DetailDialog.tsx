import { useEffect } from 'react';
import { X } from 'lucide-react';

interface Props {
  initialSection?: number;
  onClose: () => void;
}

export default function DetailDialog({ onClose }: Props) {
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
          width: 'min(420px, 100%)',
          maxHeight: '88vh',
          overflow: 'auto',
          padding: 20,
          borderColor: 'color-mix(in srgb, var(--accent) 50%, transparent)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems:'center', justifyContent: 'space-between', gap: 10, marginBottom: 14 }}>
          <div style={{ fontSize: 18, fontWeight: 900, color:'var(--text)' }}>Tentang</div>
          <button className="btn-ghost" onClick={onClose} style={{ padding: 7 }} aria-label="Tutup">
            <X size={17} />
          </button>
        </div>

        <div
          style={{
            background: 'linear-gradient(135deg, #031634, #010a15)',
            border: '1px solid rgba(0, 229, 255, 0.35)',
            borderRadius: 20,
            padding: 20,
            textAlign: 'center',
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
          <div style={{ marginTop: 14, fontSize: 12, color: '#9fb3c8', fontWeight: 700 }}>
            MANDALA Net
          </div>
        </div>
      </div>
    </div>
  );
}
