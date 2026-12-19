export const APP_META = {
  name: 'Mandala Net',
  shortName: 'MANDALA',
  version: '1.0.0',
  description: 'Network Utility & Diagnostics Platform',
  stack: 'Tauri v2 + React + TypeScript',
  platform: 'Android / Desktop / Web',
  tabs: [
    'Sinyal',
    'Force',
    'Call',
    'Redial',
    'Speed',
    'Firewall',
    'Device',
    'Tools',
    'Logs',
  ],
  features: [
    'Real-time signal & Wi-Fi monitoring',
    'Preferred network / radio info launcher',
    'Call screening & blocked call log',
    'Auto redialer foreground service',
    'Speed test (ping/jitter/loss/download/upload)',
    'Local VPN firewall + per-app rules',
    'Device/system/battery/network diagnostics',
    'Ping/HTTP/DNS/Public IP tools',
    'Local logs & settings export/import',
  ],
} as const;

export function getRuntimeInfo() {
  const nav: any = navigator as any;
  return {
    userAgent: navigator.userAgent,
    language: navigator.language,
    languages: navigator.languages?.join(', ') || navigator.language,
    online: navigator.onLine,
    platform: navigator.platform,
    cores: nav.hardwareConcurrency || 0,
    memory: nav.deviceMemory ? `${nav.deviceMemory} GB` : 'N/A',
    secureContext: window.isSecureContext,
    tauri: !!((window as any).__TAURI_INTERNALS__ || (window as any).__TAURI__),
    androidBridge: !!(window as any).AndroidMandala,
  };
}
