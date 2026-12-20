const PREFIX = 'mandala_';

export const store = {
  get<T>(key: string, fallback: T): T {
    try {
      const v = localStorage.getItem(PREFIX + key);
      if (v == null) return fallback;
      return JSON.parse(v) as T;
    } catch {
      return fallback;
    }
  },
  set<T>(key: string, value: T) {
    try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch {}
  },
  remove(key: string) {
    try { localStorage.removeItem(PREFIX + key); } catch {}
  },
};

export const KEYS = {
  theme: 'theme_amoled',
  callBlocking: 'call_blocking_enabled',
  blockMode: 'block_mode',
  blockedCalls: 'blocked_calls',
  firewallEnabled: 'firewall_enabled',
  killSwitch: 'global_kill_switch',
  blockedWifi: 'blocked_apps_wifi',
  blockedCellular: 'blocked_apps_cellular',
  blockedStats: 'blocked_data_stats',
  redialNumber: 'redial_number',
  redialDelay: 'redial_delay',
  redialRing: 'redial_ring',
  redialMax: 'redial_max',
  selectedServer: 'speed_server',
  speedConfig: 'speed_test_config',
  speedServers: 'speed_custom_servers',
  lastSpeed: 'last_speed_result',
  vpnProfiles: 'vpn_profiles',
  selectedVpnProfile: 'vpn_selected_profile',
} as const;
