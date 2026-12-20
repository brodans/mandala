import { useEffect, useMemo, useRef, useState } from 'react';
import type { SpeedTestConfig, SpeedTestServer, SpeedTestState } from '../types';
import { store, KEYS } from '../lib/storage';
import {
  SpeedTestEngine,
  defaultConfig,
  defaultServers,
  createCustomSpeedServer,
  normalizeCustomSpeedServers,
  normalizeSpeedConfig,
} from '../lib/speedtest';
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
  const [config, setConfig] = useState<SpeedTestConfig>(() => normalizeSpeedConfig(store.get(KEYS.speedConfig, defaultConfig)));
  const [state, setState] = useState<SpeedTestState>(() => store.get(KEYS.lastSpeed, initial));
  const [history, setHistory] = useState<SpeedHistoryEntry[]>(() => getSpeedHistory());
  const [customServers, setCustomServers] = useState<SpeedTestServer[]>(() => normalizeCustomSpeedServers(store.get(KEYS.speedServers, [])));
  const [serverPings, setServerPings] = useState<Record<string, number | null>>({});
  const [pingingServers, setPingingServers] = useState(false);
  const engineRef = useRef<SpeedTestEngine | null>(null);
  if (!engineRef.current) engineRef.current = new SpeedTestEngine();

  const servers = useMemo(() => [...defaultServers, ...customServers], [customServers]);
  const server = servers.find((s) => s.id === serverId) || servers[0];
  const running = state.phase === 'ping' || state.phase === 'download' || state.phase === 'upload';

  useEffect(() => { store.set(KEYS.selectedServer, serverId); }, [serverId]);
  useEffect(() => { store.set(KEYS.speedConfig, config); }, [config]);
  useEffect(() => { store.set(KEYS.speedServers, customServers); }, [customServers]);
  useEffect(() => {
    if (!servers.some((s) => s.id === serverId)) setServerId('auto');
  }, [servers, serverId]);

  const start = async () => {
    const chosen = servers.find((s) => s.id === serverId) || servers[0];
    setState((s) => ({ ...s, phase: 'ping', progress: 0, error: undefined, loadedPingMs: undefined, serverName: chosen.name }));
    await engineRef.current!.run(chosen, (s) => {
      setState(s);
      if (s.phase === 'complete') {
        store.set(KEYS.lastSpeed, s);
        setHistory(addSpeedHistory(s));
        notifySpeedTestDone(s.downloadMbps, s.uploadMbps, s.pingMs);
      }
      if (s.phase === 'error' || s.phase === 'idle') store.set(KEYS.lastSpeed, s);
    }, servers, config);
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

  const updateConfig = (patch: Partial<SpeedTestConfig>) => {
    setConfig((prev) => normalizeSpeedConfig({ ...prev, ...patch }));
  };

  const addCustomServer = (name: string, location: string, downloadUrl: string, uploadUrl: string) => {
    if (customServers.length >= 10) throw new Error('Maksimal 10 server custom dapat disimpan.');
    const server = createCustomSpeedServer(name, location, downloadUrl, uploadUrl);
    setCustomServers((current) => [...current, server]);
    setServerId(server.id);
  };

  const removeCustomServer = (id: string) => {
    setCustomServers((current) => current.filter((server) => server.id !== id));
    if (serverId === id) setServerId('auto');
  };

  const pingAllServers = async () => {
    if (pingingServers) return;
    setPingingServers(true);
    try {
      const results = await engineRef.current!.pingServers(servers, (r) => {
        setServerPings((prev) => ({ ...prev, [r.serverId]: r.pingMs }));
      });
      const map: Record<string, number | null> = {};
      for (const r of results) map[r.serverId] = r.pingMs;
      setServerPings(map);
    } finally {
      setPingingServers(false);
    }
  };

  return {
    serverId, setServerId, server, servers, state, running, start, stop,
    addCustomServer, removeCustomServer,
    history, clearHistory,
    config, updateConfig,
    serverPings, pingingServers, pingAllServers,
  };
}
