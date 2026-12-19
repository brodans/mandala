import { AlertCircle, CheckCircle2, Info, X, AlertTriangle } from 'lucide-react';
import { useToasts } from '../hooks/useToast';
import { dismissToast, type ToastTone } from '../lib/toast';

function iconFor(tone: ToastTone) {
  switch (tone) {
    case 'success': return <CheckCircle2 size={16} color="var(--good)" />;
    case 'warn': return <AlertTriangle size={16} color="var(--warn)" />;
    case 'error': return <AlertCircle size={16} color="var(--bad)" />;
    default: return <Info size={16} color="var(--accent)" />;
  }
}

function borderFor(tone: ToastTone) {
  switch (tone) {
    case 'success': return 'var(--good)';
    case 'warn': return 'var(--warn)';
    case 'error': return 'var(--bad)';
    default: return 'var(--accent)';
  }
}

export default function ToastContainer() {
  const toasts = useToasts();
  if (!toasts.length) return null;

  return (
    <div
      style={{
        position: 'fixed',
        top: 'calc(72px + env(safe-area-inset-top))',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 200,
        display: 'grid',
        gap: 8,
        width: 'min(420px, calc(100vw - 24px))',
        pointerEvents: 'none',
      }}
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className="fade-in"
          style={{
            pointerEvents: 'auto',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '11px 14px',
            borderRadius: 14,
            background: 'var(--surface)',
            border: `1px solid color-mix(in srgb, ${borderFor(t.tone)} 55%, var(--border))`,
            boxShadow: '0 10px 28px rgba(0,0,0,0.35)',
            color: 'var(--text)',
            fontSize: 13,
            fontWeight: 700,
          }}
        >
          {iconFor(t.tone)}
          <span style={{ flex: 1, minWidth: 0 }}>{t.text}</span>
          <button
            onClick={() => dismissToast(t.id)}
            aria-label="Tutup notifikasi"
            style={{ color: 'var(--muted)', display: 'flex', alignItems: 'center' }}
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
