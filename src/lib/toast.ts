export type ToastTone = 'info' | 'success' | 'warn' | 'error';

export interface ToastMessage {
  id: string;
  text: string;
  tone: ToastTone;
}

type Listener = (toasts: ToastMessage[]) => void;

let current: ToastMessage[] = [];
const listeners = new Set<Listener>();

function emit() {
  listeners.forEach((fn) => fn(current));
}

export function showToast(text: string, tone: ToastTone = 'info', durationMs = 2400) {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  current = [...current, { id, text, tone }].slice(-4);
  emit();
  window.setTimeout(() => {
    current = current.filter((t) => t.id !== id);
    emit();
  }, durationMs);
}

export function dismissToast(id: string) {
  current = current.filter((t) => t.id !== id);
  emit();
}

export function subscribeToasts(fn: Listener): () => void {
  listeners.add(fn);
  fn(current);
  return () => { listeners.delete(fn); };
}
