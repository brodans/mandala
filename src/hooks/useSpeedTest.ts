import { useEffect, useRef, useState } from 'react';
import type { SpeedTestState, SpeedTestServer } from '../types';
import { store, KEYS } from '../lib/storage';
import { SpeedTestEngine, defaultServers } from '../lib/speedtest';
import { addSpeedHistory, getSpeedHistory, clearSpeedHistory, type SpeedHistoryEntry } from '../lib/speedHistory';
import { notifySpeedTestDone } from '../lib/notifications';
import { showConfirm } from '../lib/uiDialog';

const initial: SpeedTestState = {
  phase: 'idle',
  progress: 0,
  pingMs: 0,
  jitterMs: 0,
  packetLoss: 0,
  downloadMbps: 0,
  uploadMbps: 0,
  currentSpeedMbps: 0,
};

export function useSpeedTest() {
  const [serverId, setServerId] = useState(() => store.get(KEYS.selectedServer, 'auto'));
  const [state, setState] = useState<SpeedTestState>(() => store.get(KEYS.lastSpeed, initial));
  const [history, setHistory] = useState<SpeedHistoryEntry[]>(() => getSpeedHistory());
  const engineRef = useRef<SpeedTestEngine | null>(null);
  if (!engineRef.current) engineRef.current = new SpeedTestEngine();

  const server = defaultServers.find((s) => s.id === serverId) || defaultServers[0];
  const running = state.phase === 'ping' || state.phase === 'download' || state.phase === 'upload';

  useEffect(() => { store.set(KEYS.selectedServer, serverId); }, [serverId]);

  const start = async () => {
    setState((s) => ({ ...s, phase: 'ping', progress: 0, error: undefined, serverName: server.name }));
    await engineRef.current!.run(server, (s) => {
      setState(s);
      if (s.phase === 'complete') {
        store.set(KEYS.lastSpeed, s);
        setHistory(addSpeedHistory(s));
        notifySpeedTestDone(s.downloadMbps, s.uploadMbps, s.pingMs);
      }
      if (s.phase === 'error' || s.phase === 'idle') store.set(KEYS.lastSpeed, s);
    });
  };

  const stop = () => {
    engineRef.current?.stop();
    setState((s) => ({ ...s, phase: 'idle', progress: 0, currentSpeedMbps: 0 }));
  };

  const clearHistory = async () => {
    const ok = await showConfirm('Hapus semua riwayat speed test?', { title: 'Hapus Riwayat', confirmText: 'Hapus', cancelText: 'Batal', tone: 'danger' });
    if (!ok) return;
    clearSpeedHistory();
    setHistory([]);
  };

  return { serverId, setServerId, server, state, running, start, stop, history, clearHistory, servers: defaultServers };
}
