import { useCallback, useEffect, useState } from 'react';
import type { DeviceSnapshot } from '../types';
import * as bridge from '../lib/bridge';
import { useInterval } from './useInterval';

export type DeviceSubTab = 'soc' | 'device' | 'system' | 'battery' | 'thermal' | 'network' | 'sensors';

export function useDeviceInfo() {
  const [snap, setSnap] = useState<DeviceSnapshot | null>(null);
  const [tab, setTab] = useState<DeviceSubTab>('device');
  const [net, setNet] = useState(() => {
    const nav: any = navigator as any;
    const c = nav.connection || nav.mozConnection || nav.webkitConnection;
    return { online: navigator.onLine, type: c?.effectiveType || '-', downlink: c?.downlink || 0, rtt: c?.rtt || 0 };
  });

  const load = useCallback(async () => {
    const d = await bridge.getDeviceSnapshot();
    setSnap(d);
    const nav: any = navigator as any;
    const c = nav.connection || nav.mozConnection || nav.webkitConnection;
    setNet({ online: navigator.onLine, type: c?.effectiveType || '-', downlink: c?.downlink || 0, rtt: c?.rtt || 0 });
  }, []);

  useEffect(() => { load(); }, [load]);
  useInterval(load, 5000, tab === 'battery' || tab === 'thermal' || tab === 'network');

  return { snap, tab, setTab, net, load };
}
