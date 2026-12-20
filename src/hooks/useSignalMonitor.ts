import { useCallback, useEffect, useState } from 'react';
import type { SignalInfo } from '../types';
import { defaultSignal } from '../types';
import * as bridge from '../lib/bridge';
import { useInterval } from './useInterval';
import { SIGNAL_POLL_MS, BACKGROUND_POLL_MS } from '../lib/constants';

export function useSignalMonitor(active: boolean) {
  const [signal, setSignal] = useState<SignalInfo>(defaultSignal);
  const [tick, setTick] = useState(0);

  const refreshSignal = useCallback(async () => {
    try {
      const s = await bridge.getSignalInfo();
      setSignal((prev) => {
        const cellHistory = s.cellHistory?.length
          ? s.cellHistory
          : s.dbm > -127 ? [...prev.cellHistory, s.dbm].slice(-30) : [];
        const wifiHistory = s.wifiHistory?.length
          ? s.wifiHistory
          : s.isWifiConnected && s.wifiDbm > -127 ? [...prev.wifiHistory, s.wifiDbm].slice(-30) : [];
        return { ...prev, ...s, cellHistory, wifiHistory };
      });
    } catch {
      // ignore transient errors
    }
  }, []);

  useEffect(() => { refreshSignal(); }, [refreshSignal, tick]);
  useInterval(() => { refreshSignal(); }, SIGNAL_POLL_MS, active);
  useInterval(() => { setTick((t) => t + 1); }, BACKGROUND_POLL_MS, !active);

  return { signal, refreshSignal };
}
