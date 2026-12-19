import { useEffect, useState } from 'react';
import type { BlockedCall } from '../types';
import { store, KEYS } from '../lib/storage';
import { uid } from '../lib/format';
import * as bridge from '../lib/bridge';

export function useCallScreen() {
  const [enabled, setEnabled] = useState<boolean>(() => store.get(KEYS.callBlocking, false));
  const [mode, setMode] = useState<number>(() => store.get(KEYS.blockMode, 0));
  const [roleHeld, setRoleHeld] = useState<boolean>(() => bridge.isCallScreenRoleHeld());
  const [logs, setLogs] = useState<BlockedCall[]>(() => store.get(KEYS.blockedCalls, []));

  useEffect(() => { store.set(KEYS.callBlocking, enabled); bridge.setCallBlocking(enabled, mode); }, [enabled, mode]);
  useEffect(() => { store.set(KEYS.blockMode, mode); bridge.setCallBlocking(enabled, mode); }, [mode, enabled]);
  useEffect(() => { store.set(KEYS.blockedCalls, logs); }, [logs]);

  const refreshLogs = () => {
    const native = bridge.getBlockedCalls();
    if (native && native.length) { setLogs(native); store.set(KEYS.blockedCalls, native); }
    setRoleHeld(bridge.isCallScreenRoleHeld());
  };

  useEffect(() => { refreshLogs(); }, []);

  const clearLogs = () => {
    setLogs([]);
    store.set(KEYS.blockedCalls, []);
    bridge.clearBlockedCallsNative();
  };

  const addDemo = () => {
    const entry: BlockedCall = { id: uid(), phoneNumber: 'Unknown Number', timestamp: Date.now(), rxtype: 'SILENT_REJECT' };
    setLogs((prev) => [entry, ...prev].slice(0, 50));
  };

  return { enabled, setEnabled, mode, setMode, roleHeld, logs, refreshLogs, clearLogs, addDemo };
}
