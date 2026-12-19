import { useEffect, useState } from 'react';
import { subscribeToasts, type ToastMessage } from '../lib/toast';

export function useToasts() {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  useEffect(() => subscribeToasts(setToasts), []);
  return toasts;
}
