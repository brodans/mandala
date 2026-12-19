import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppInfo } from '../types';
import { store, KEYS } from '../lib/storage';
import * as bridge from '../lib/bridge';

export function useFirewall() {
  const [enabled, setEnabled] = useState<boolean>(() =>
    bridge.isNativeAndroid() ? bridge.isFirewallRunning() : store.get(KEYS.firewallEnabled, false)
  );
  const [killSwitch, setKillSwitch] = useState<boolean>(() => store.get(KEYS.killSwitch, false));
  const [apps, setApps] = useState<AppInfo[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const mountedRef = useRef(false);

  const loadApps = useCallback(async () => {
    setLoading(true);
    try {
      const list = await bridge.getInstalledApps();
      const wifi = new Set<string>(store.get(KEYS.blockedWifi, []));
      const cell = new Set<string>(store.get(KEYS.blockedCellular, []));
      setApps(
        list.map((a) => ({
          ...a,
          isBlockedWifi: bridge.isNativeAndroid() ? a.isBlockedWifi || wifi.has(a.packageName) : wifi.has(a.packageName),
          isBlockedCellular: bridge.isNativeAndroid() ? a.isBlockedCellular || cell.has(a.packageName) : cell.has(a.packageName),
        }))
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadApps(); }, [loadApps]);

  useEffect(() => {
    store.set(KEYS.firewallEnabled, enabled);
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    if (enabled) bridge.startFirewall();
    else bridge.stopFirewall();
  }, [enabled]);

  useEffect(() => {
    store.set(KEYS.killSwitch, killSwitch);
    bridge.setKillSwitch(killSwitch);
  }, [killSwitch]);

  const persistRules = (next: AppInfo[]) => {
    const wifi = next.filter((a) => a.isBlockedWifi).map((a) => a.packageName);
    const cell = next.filter((a) => a.isBlockedCellular).map((a) => a.packageName);
    store.set(KEYS.blockedWifi, wifi);
    store.set(KEYS.blockedCellular, cell);
    bridge.setFirewallApps(wifi, cell);
  };

  const toggleApp = (pkg: string, kind: 'wifi' | 'cell') => {
    setApps((prev) => {
      const next = prev.map((a) =>
        a.packageName === pkg
          ? {
              ...a,
              isBlockedWifi: kind === 'wifi' ? !a.isBlockedWifi : a.isBlockedWifi,
              isBlockedCellular: kind === 'cell' ? !a.isBlockedCellular : a.isBlockedCellular,
            }
          : a
      );
      persistRules(next);
      return next;
    });
  };

  const filtered = apps.filter((a) => {
    const q = query.toLowerCase().trim();
    if (!q) return true;
    return a.name.toLowerCase().includes(q) || a.packageName.toLowerCase().includes(q);
  });

  const blockedCount = apps.filter((a) => a.isBlockedWifi || a.isBlockedCellular).length;

  const applyRules = (next: AppInfo[]) => {
    setApps(next);
    persistRules(next);
  };

  return {
    enabled, setEnabled,
    killSwitch, setKillSwitch,
    apps, filtered, query, setQuery,
    loading, loadApps, toggleApp, applyRules, blockedCount,
  };
}
