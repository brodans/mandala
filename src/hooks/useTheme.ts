import { useEffect } from 'react';
import { KEYS, store } from '../lib/storage';
import { usePersistentState } from './usePersistentState';
import { setAmoledThemeNative, setSystemBarTheme } from '../lib/bridge';

export function useTheme() {
  const [amoled, setAmoled] = usePersistentState<boolean>(KEYS.theme, true);
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', amoled ? 'amoled' : 'light');
    store.set(KEYS.theme, amoled);
    setAmoledThemeNative(amoled);
    const darkBars = amoled; // amoled = dark background; light theme uses light background
    setSystemBarTheme(darkBars);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', amoled ? '#000000' : '#F7F9FC');
  }, [amoled]);
  return { amoled, setAmoled, toggle: () => setAmoled(v => !v) };
}
