import { useEffect, useState } from 'react';
import { store } from '../lib/storage';

export function usePersistentState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => store.get<T>(key, initial));
  useEffect(() => { store.set(key, value); }, [key, value]);
  return [value, setValue] as const;
}
