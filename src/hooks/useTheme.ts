import { useEffect, useRef } from 'react';
import { KEYS, store } from '../lib/storage';
import { usePersistentState } from './usePersistentState';
import { setAmoledThemeNative, setSystemBarTheme } from '../lib/bridge';

export function useTheme() {
  const [amoled, setAmoled] = usePersistentState<boolean>(KEYS.theme, true);
  const hasAppliedTheme = useRef(false);
  useEffect(() => {
    const root = document.documentElement;
    const shouldAnimate = hasAppliedTheme.current && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (shouldAnimate) root.classList.add('theme-transitioning');
    root.setAttribute('data-theme', amoled ? 'amoled' : 'light');
    store.set(KEYS.theme, amoled);
    setAmoledThemeNative(amoled);
    const darkBars = amoled; // amoled = dark background; light theme uses light background
    setSystemBarTheme(darkBars);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', amoled ? '#0b0e1b' : '#f4f6fc');
    const timeout = shouldAnimate ? window.setTimeout(() => root.classList.remove('theme-transitioning'), 320) : undefined;
    hasAppliedTheme.current = true;
    return () => {
      if (timeout !== undefined) window.clearTimeout(timeout);
      root.classList.remove('theme-transitioning');
    };
  }, [amoled]);
  return { amoled, setAmoled, toggle: () => setAmoled(v => !v) };
}
