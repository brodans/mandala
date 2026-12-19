import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';

interface Props { onDone: () => void; }

const steps = [
  [14, 'Initializing telemetry core...'],
  [32, 'Scanning radio & Wi-Fi sensors...'],
  [54, 'Preparing speed engine...'],
  [74, 'Loading local VPN firewall...'],
  [90, 'Syncing preferences...'],
  [100, 'System Ready'],
] as const;

export default function Splash({ onDone }: Props) {
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('Initializing telemetry core...');

  useEffect(() => {
    let i = 0;
    const t = setInterval(() => {
      const s = steps[i];
      if (!s) {
        clearInterval(t);
        setTimeout(onDone, 220);
        return;
      }
      setProgress(s[0]);
      setStatus(s[1]);
      i++;
    }, 260);
    return () => clearInterval(t);
  }, [onDone]);

  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        background: 'var(--bg)',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* Radar rings matching Kotlin AnimatedSplashScreen */}
      <div
        className="radar-ping"
        style={{
          position: 'absolute',
          width: 220,
          height: 220,
          borderRadius: '50%',
          border: '1px solid color-mix(in srgb, var(--accent) 28%, transparent)',
          pointerEvents: 'none',
        }}
      />
      <div
        style={{
          position: 'absolute',
          width: 320,
          height: 320,
          borderRadius: '50%',
          background: 'radial-gradient(circle, color-mix(in srgb, var(--accent) 22%, transparent), transparent 70%)',
          pointerEvents: 'none',
        }}
      />

      <div style={{ width: 'min(360px, 100%)', textAlign: 'center', position: 'relative', zIndex: 1 }}>
        <div
          className="pulse-glow"
          style={{
            width: 112,
            height: 112,
            margin: '0 auto 24px',
            borderRadius: 30,
            background: 'var(--surface)',
            border: '1.5px solid color-mix(in srgb, var(--accent) 45%, transparent)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          <img
            src="/mandala.png"
            alt="MANDALA"
            style={{ width: 82, height: 82, objectFit: 'contain' }}
          />
        </div>

        <h1
          style={{
            margin: 0,
            fontSize: 32,
            lineHeight: 1.1,
            fontWeight: 900,
            letterSpacing: 3,
            color: 'var(--text)',
            textShadow: '0 2px 14px color-mix(in srgb, var(--accent) 35%, transparent)',
          }}
        >
          MANDALA
        </h1>
        <p
          style={{
            margin: '8px 0 32px',
            color: 'var(--accent)',
            fontSize: 10,
            fontWeight: 800,
            letterSpacing: 1.6,
            textTransform: 'uppercase',
          }}
        >
          Mobile Advanced Network Device and Local Access
        </p>

        <div
          style={{
            width: '100%',
            height: 8,
            borderRadius: 4,
            border: '1px solid color-mix(in srgb, var(--accent) 45%, transparent)',
            padding: 1,
            overflow: 'hidden',
            background: 'var(--surface)',
          }}
        >
          <div
            style={{
              height: '100%',
              borderRadius: 3,
              width: `${progress}%`,
              background: 'linear-gradient(90deg, color-mix(in srgb, var(--accent) 60%, transparent), var(--accent))',
              transition: 'width 0.25s ease',
            }}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 10, fontSize: 11.5 }}>
          <span style={{ color: 'var(--muted)', fontWeight: 600 }}>{status}</span>
          <span style={{ color: 'var(--text)', fontWeight: 800, fontFamily: 'ui-monospace, monospace' }}>{progress}%</span>
        </div>

        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            marginTop: 32,
            padding: '8px 14px',
            borderRadius: 12,
            border: '1px solid color-mix(in srgb, var(--accent) 24%, transparent)',
            background: 'var(--surface)',
            color: 'var(--accent)',
            fontSize: 11,
            fontWeight: 800,
            letterSpacing: 0.6,
          }}
        >
          <ShieldCheck size={15} />
          <span>ZERO-TRUST LOCAL ARCHITECTURE</span>
        </div>
      </div>
    </div>
  );
}
