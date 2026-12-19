import { useEffect, useState } from 'react';
import { store } from '../lib/storage';
import { uid } from '../lib/format';

export interface RedialPreset {
  id: string;
  label: string;
  number: string;
  delay: number;
  ring: number;
  maxRetries: number;
}

export interface RedialSessionLog {
  id: string;
  number: string;
  attempts: number;
  outcome: string;
  timestamp: number;
}

const PRESETS_KEY = 'redial_presets_v1';
const LOGS_KEY = 'redial_session_logs_v1';

const DEFAULT_PRESETS: RedialPreset[] = [
  { id: 'preset-cs', label: 'CS Cepat', number: '188', delay: 5, ring: 18, maxRetries: 10 },
  { id: 'preset-busy', label: 'Retry Intensif', number: '', delay: 3, ring: 15, maxRetries: 30 },
];

export function useRedialPresets() {
  const [presets, setPresets] = useState<RedialPreset[]>(() => store.get(PRESETS_KEY, DEFAULT_PRESETS));
  const [sessionLogs, setSessionLogs] = useState<RedialSessionLog[]>(() => store.get(LOGS_KEY, []));

  useEffect(() => { store.set(PRESETS_KEY, presets); }, [presets]);
  useEffect(() => { store.set(LOGS_KEY, sessionLogs); }, [sessionLogs]);

  const addPreset = (p: Omit<RedialPreset, 'id'>) => {
    setPresets((prev) => [{ ...p, id: uid() }, ...prev].slice(0, 20));
  };

  const removePreset = (id: string) => {
    setPresets((prev) => prev.filter((p) => p.id !== id));
  };

  const recordSession = (number: string, attempts: number, outcome: string) => {
    if (!number.trim()) return;
    setSessionLogs((prev) => [{ id: uid(), number, attempts, outcome, timestamp: Date.now() }, ...prev].slice(0, 50));
  };

  const clearSessions = () => setSessionLogs([]);

  return { presets, addPreset, removePreset, sessionLogs, recordSession, clearSessions };
}
