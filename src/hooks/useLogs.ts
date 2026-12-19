import { useEffect, useState } from 'react';
import { getSpeedHistory, clearSpeedHistory } from '../lib/speedHistory';
import { store, KEYS } from '../lib/storage';
import { getAppLogs, clearAppLogs } from '../lib/logs';
import * as bridge from '../lib/bridge';
import type { BlockedCall } from '../types';
import { showConfirm } from '../lib/uiDialog';

export type LogsSubTab = 'speed' | 'calls' | 'apps' | 'firewall';

export function useLogs() {
  const [tab, setTab] = useState<LogsSubTab>('speed');
  const [speed, setSpeed] = useState(() => getSpeedHistory());
  const [calls, setCalls] = useState<BlockedCall[]>(() => store.get(KEYS.blockedCalls, []));
  const [appLogs, setAppLogs] = useState(() => getAppLogs());
  const [stats, setStats] = useState<Record<string, number>>(() => store.get<Record<string, number>>(KEYS.blockedStats, {}));

  const refresh = () => {
    setSpeed(getSpeedHistory());
    const nativeCalls = bridge.getBlockedCalls();
    if (bridge.isNativeAndroid()) {
      setCalls(nativeCalls);
      store.set(KEYS.blockedCalls, nativeCalls);
      const nativeStats = bridge.getBlockedDataStats();
      setStats(nativeStats);
      store.set(KEYS.blockedStats, nativeStats);
    } else {
      setCalls(store.get(KEYS.blockedCalls, []));
      setStats(store.get<Record<string, number>>(KEYS.blockedStats, {}));
    }
    setAppLogs(getAppLogs());
  };

  useEffect(() => { refresh(); }, []);

  const clearCurrent = async () => {
    const labels: Record<LogsSubTab, string> = { speed: 'riwayat speed test', calls: 'log panggilan diblokir', apps: 'log aplikasi', firewall: 'statistik firewall' };
    const ok = await showConfirm(`Hapus ${labels[tab]}?`, { title: 'Hapus Data', confirmText: 'Hapus', cancelText: 'Batal', tone: 'danger' });
    if (!ok) return;
    if (tab === 'speed') { clearSpeedHistory(); setSpeed([]); }
    if (tab === 'calls') {
      store.set(KEYS.blockedCalls, []);
      bridge.clearBlockedCallsNative();
      setCalls([]);
    }
    if (tab === 'apps') { clearAppLogs(); setAppLogs([]); }
    if (tab === 'firewall') {
      store.set(KEYS.blockedStats, {});
      bridge.clearBlockedDataStats();
      setStats({});
    }
  };

  const blockedWifi = store.get<string[]>(KEYS.blockedWifi, []);
  const blockedCell = store.get<string[]>(KEYS.blockedCellular, []);

  return { tab, setTab, speed, calls, appLogs, refresh, clearCurrent, blockedWifi, blockedCell, stats };
}
