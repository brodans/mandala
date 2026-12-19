export const SIGNAL_POLL_MS = 2000;
export const BACKGROUND_POLL_MS = 6000;
export const SPEED_HISTORY_LIMIT = 20;
export const APP_LOG_LIMIT = 200;
export const BLOCKED_CALL_LIMIT = 50;

export const THEME_OPTIONS = [
  { id: 'dark', label: 'Dark' },
  { id: 'amoled', label: 'AMOLED' },
] as const;

export const DEFAULT_PING_TARGETS = [
  'https://www.google.com/generate_204',
  'https://cloudflare.com/cdn-cgi/trace',
  'https://1.1.1.1/cdn-cgi/trace',
  'https://www.gstatic.com/generate_204',
];
