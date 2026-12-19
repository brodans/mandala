import { store } from './storage';

export type LogLevel = 'info' | 'warn' | 'error' | 'success';

export interface AppLogEntry {
  id: string;
  ts: number;
  level: LogLevel;
  source: string;
  message: string;
}

const KEY = 'app_logs_v1';
const LIMIT = 200;

export function getAppLogs(): AppLogEntry[] {
  return store.get<AppLogEntry[]>(KEY, []);
}

export function addAppLog(level: LogLevel, source: string, message: string): AppLogEntry[] {
  const entry: AppLogEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    ts: Date.now(),
    level,
    source,
    message,
  };
  const next = [entry, ...getAppLogs()].slice(0, LIMIT);
  store.set(KEY, next);
  return next;
}

export function clearAppLogs() {
  store.set(KEY, []);
}

export function formatLogLevel(level: LogLevel): string {
  switch (level) {
    case 'success': return 'SUCCESS';
    case 'warn': return 'WARN';
    case 'error': return 'ERROR';
    default: return 'INFO';
  }
}

export function logLevelColor(level: LogLevel): string {
  switch (level) {
    case 'success': return '#22c55e';
    case 'warn': return '#f59e0b';
    case 'error': return '#ef4444';
    default: return '#60a5fa';
  }
}
