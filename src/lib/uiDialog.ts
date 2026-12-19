export type DialogKind = 'alert' | 'confirm';

export interface DialogPayload {
  id: number;
  kind: DialogKind;
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  tone?: 'default' | 'danger';
  resolve: (v: boolean) => void;
}

type Listener = (d: DialogPayload | null) => void;
let listener: Listener | null = null;
let current: DialogPayload | null = null;
let seq = 1;

export function subscribeDialog(fn: Listener) {
  listener = fn;
  fn(current);
  return () => { if (listener === fn) listener = null; };
}

function push(kind: DialogKind, message: string, opts?: Partial<Omit<DialogPayload, 'id'|'kind'|'message'|'resolve'>>): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    current = { id: seq++, kind, message, resolve, ...opts };
    listener?.(current);
  });
}

export function closeDialog(result: boolean) {
  if (!current) return;
  const d = current;
  current = null;
  listener?.(null);
  d.resolve(result);
}

export function showAlert(message: string, opts?: { title?: string; confirmText?: string }) {
  return push('alert', message, { title: opts?.title || 'Informasi', confirmText: opts?.confirmText || 'OK' });
}

export function showConfirm(message: string, opts?: { title?: string; confirmText?: string; cancelText?: string; tone?: 'default' | 'danger' }) {
  return push('confirm', message, {
    title: opts?.title || 'Konfirmasi',
    confirmText: opts?.confirmText || 'Ya',
    cancelText: opts?.cancelText || 'Batal',
    tone: opts?.tone || 'default',
  });
}
