import { useEffect, useState } from 'react';
import { AlertTriangle, Info, X } from 'lucide-react';
import { closeDialog, subscribeDialog, type DialogPayload } from '../lib/uiDialog';

export default function UiDialogHost() {
  const [dialog, setDialog] = useState<DialogPayload | null>(null);

  useEffect(() => subscribeDialog(setDialog), []);

  useEffect(() => {
    if (!dialog) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeDialog(false);
      if (e.key === 'Enter') closeDialog(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dialog]);

  if (!dialog) return null;

  const isConfirm = dialog.kind === 'confirm';
  const danger = dialog.tone === 'danger';

  return (
    <div
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.62)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) closeDialog(false); }}
    >
      <div className="card fade-in" style={{ width: 'min(460px, 100%)', padding: 0, overflow: 'hidden', border: '1px solid var(--border)' }} role="dialog" aria-modal="true">
        <div style={{ padding: '16px 18px', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, borderBottom: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            <div style={{ width: 36, height: 36, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', background: danger ? 'rgba(239,68,68,.12)' : 'rgba(59,130,246,.12)', color: danger ? 'var(--bad)' : 'var(--accent)', flexShrink: 0 }}>
              {danger ? <AlertTriangle size={18} /> : <Info size={18} />}
            </div>
            <div>
              <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text)' }}>{dialog.title}</div>
              <div style={{ marginTop: 8, fontSize: 13, color: 'var(--muted)', lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{dialog.message}</div>
            </div>
          </div>
          <button className="btn-ghost" onClick={() => closeDialog(false)} style={{ padding: 6, flexShrink: 0 }} aria-label="Tutup"><X size={16} /></button>
        </div>
        <div style={{ padding: '14px 18px', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          {isConfirm && (
            <button className="btn-ghost" onClick={() => closeDialog(false)} style={{ minWidth: 96 }}>{dialog.cancelText || 'Batal'}</button>
          )}
          <button
            className={danger ? 'btn-danger' : 'btn-primary'}
            onClick={() => closeDialog(true)}
            style={{ minWidth: 96 }}
            autoFocus
          >
            {dialog.confirmText || 'OK'}
          </button>
        </div>
      </div>
    </div>
  );
}
