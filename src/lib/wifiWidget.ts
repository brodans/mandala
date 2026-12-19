/**
 * Network home-screen widget configuration (Wi-Fi + mobile data).
 * The same normalized shape is persisted in Android SharedPreferences by
 * `WifiWidgetProvider` (via MandalaBridge) and read back by the widget provider.
 */
export interface WifiWidgetConfig {
  title: string;
  showTitle: boolean;
  showStatus: boolean;
  showSignal: boolean;
  showIp: boolean;
  showExtra: boolean;
  showBand: boolean;
  showChannel: boolean;
  showLinkSpeed: boolean;
  showBssid: boolean;
  showSecurity: boolean;
  showUpdated: boolean;
  showButtons: boolean;
  /** Auto-refresh interval in minutes; 0 = manual/event driven only. */
  refreshMin: number;
}

export const WIFI_WIDGET_REFRESH_OPTIONS = [0, 15, 30, 60, 180, 360] as const;

export const defaultWifiWidgetConfig: WifiWidgetConfig = {
  title: 'Mandala Jaringan',
  showTitle: true,
  showStatus: true,
  showSignal: true,
  showIp: true,
  showExtra: true,
  showBand: true,
  showChannel: true,
  showLinkSpeed: true,
  showBssid: false,
  showSecurity: true,
  showUpdated: false,
  showButtons: true,
  refreshMin: 30,
};

export const WIFI_WIDGET_PREVIEW_KEY = 'mandala_wifi_widget_cfg';

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/** Clamp/validate arbitrary persisted config into a safe widget config. */
export function normalizeWifiWidgetConfig(raw: unknown): WifiWidgetConfig {
  const c = (raw && typeof raw === 'object' ? raw : {}) as Partial<WifiWidgetConfig>;
  const titleRaw = typeof c.title === 'string' ? c.title.replace(/\s+/g, ' ').trim() : '';
  const title = (titleRaw || defaultWifiWidgetConfig.title).slice(0, 40);
  const refresh = Number(c.refreshMin);
  const refreshMin = (WIFI_WIDGET_REFRESH_OPTIONS as readonly number[]).includes(refresh)
    ? refresh
    : (WIFI_WIDGET_REFRESH_OPTIONS.reduce((best, opt) =>
        Math.abs(opt - (Number.isFinite(refresh) ? refresh : defaultWifiWidgetConfig.refreshMin)) <
        Math.abs(best - (Number.isFinite(refresh) ? refresh : defaultWifiWidgetConfig.refreshMin)) ? opt : best,
      defaultWifiWidgetConfig.refreshMin));
  return {
    title,
    showTitle: bool(c.showTitle, defaultWifiWidgetConfig.showTitle),
    showStatus: bool(c.showStatus, defaultWifiWidgetConfig.showStatus),
    showSignal: bool(c.showSignal, defaultWifiWidgetConfig.showSignal),
    showIp: bool(c.showIp, defaultWifiWidgetConfig.showIp),
    showExtra: bool(c.showExtra, defaultWifiWidgetConfig.showExtra),
    showBand: bool(c.showBand, defaultWifiWidgetConfig.showBand),
    showChannel: bool(c.showChannel, defaultWifiWidgetConfig.showChannel),
    showLinkSpeed: bool(c.showLinkSpeed, defaultWifiWidgetConfig.showLinkSpeed),
    showBssid: bool(c.showBssid, defaultWifiWidgetConfig.showBssid),
    showSecurity: bool(c.showSecurity, defaultWifiWidgetConfig.showSecurity),
    showUpdated: bool(c.showUpdated, defaultWifiWidgetConfig.showUpdated),
    showButtons: bool(c.showButtons, defaultWifiWidgetConfig.showButtons),
    refreshMin,
  };
}

export function refreshLabel(min: number): string {
  if (min <= 0) return 'Manual / event';
  if (min < 60) return `Setiap ${min} menit`;
  const h = min / 60;
  return `Setiap ${Number.isInteger(h) ? h : h.toFixed(1)} jam`;
}
