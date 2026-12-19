import { store, KEYS } from './storage';
import { getSpeedHistory } from './speedHistory';
import type { BlockedCall } from '../types';

export function getDashboardSummary() {
  const speed = getSpeedHistory();
  const calls = store.get<BlockedCall[]>(KEYS.blockedCalls, []);
  const blockedWifi = store.get<string[]>(KEYS.blockedWifi, []);
  const blockedCell = store.get<string[]>(KEYS.blockedCellular, []);
  const firewallEnabled = store.get<boolean>(KEYS.firewallEnabled, false);
  const killSwitch = store.get<boolean>(KEYS.killSwitch, false);

  return {
    latestSpeed: speed[0],
    speedCount: speed.length,
    blockedCallsCount: calls.length,
    lastBlockedCall: calls[0],
    blockedWifiCount: blockedWifi.length,
    blockedCellCount: blockedCell.length,
    firewallEnabled,
    killSwitch,
  };
}
