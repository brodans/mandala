/**
 * Native bridge layer.
 * - On Android (Tauri WebView patched): uses window.AndroidMandala injected by MainActivity.
 * - On Desktop Tauri: uses invoke() for available commands.
 * - On plain browser dev: returns safe fallbacks so the UI remains fully usable.
 */
import type { SignalInfo, AppInfo, BlockedCall, BlockedAttempt, DeviceSnapshot, WifiNetwork } from '../types';
import { WIFI_WIDGET_PREVIEW_KEY, defaultWifiWidgetConfig, normalizeWifiWidgetConfig, type WifiWidgetConfig } from './wifiWidget';
import { defaultSignal } from '../types';
import { showAlert } from './uiDialog';

declare global {
  interface Window {
    AndroidMandala?: {
      getSignalInfo?: () => string;
      refreshSignal?: () => void;
      getInstalledApps?: () => string;
      getAppIcon?: (packageName: string) => string;
      getDeviceSnapshot?: () => string;
      openNetworkSettings?: () => void;
      openWifiSettings?: () => void;
      openWifiPanel?: () => void;
      openRadioInfo?: () => void;
      requestPhonePermission?: () => void;
      requestLocationPermission?: () => void;
      requestNotificationPermission?: () => void;
      requestCallScreenRole?: () => void;
      isCallScreenRoleHeld?: () => boolean;
      canDrawOverlays?: () => boolean;
      pickContact?: () => void;
      startFirewall?: () => void;
      stopFirewall?: () => void;
      isFirewallRunning?: () => boolean;
      setFirewallApps?: (wifiJson: string, cellJson: string) => void;
      setKillSwitch?: (enabled: boolean) => void;
      getBlockedDataStats?: () => string;
      clearBlockedDataStats?: () => void;
      getBlockedAttempts?: () => string;
      clearBlockedAttempts?: () => void;
      startRedialer?: (number: string, delay: number, ring: number, max: number) => void;
      toggleRedialerPause?: () => void;
      stopRedialer?: () => void;
      getRedialerState?: () => string;
      getBlockedCalls?: () => string;
      clearBlockedCalls?: () => void;
      setCallBlocking?: (enabled: boolean, mode: number) => void;
      openOverlaySettings?: () => void;
      openAppSettings?: () => void;
      openBatterySettings?: () => void;
      getNetworkMode?: () => string;
      getWifiScan?: () => string;
      getWifiRecoveryInfo?: () => string;
      setWifiEnabled?: (enabled: boolean) => string;
      reconnectWifi?: () => string;
      shareText?: (text: string) => void;
      saveImageBase64?: (fileName: string, base64DataUrl: string) => string;
      getPlatform?: () => string;
      hasPermission?: (perm: string) => boolean;
      getPendingTab?: () => number;
      isAmoledTheme?: () => boolean;
      setAmoledTheme?: (enabled: boolean) => void;
      setSystemBarTheme?: (dark: boolean) => void;
      openDeveloperOptions?: () => void;
      openLocationSettings?: () => void;
      // Mock location (native Android)
      startMockLocation?: (lat: number, lng: number, speedKmh: number) => void;
      stopMockLocation?: () => void;
      updateMockLocation?: (lat: number, lng: number, speedKmh: number, bearing: number) => void;
      isMockLocationRunning?: () => boolean;
      getMockLocationStatus?: () => string;
      setMockRoute?: (routeJson: string, speedKmh: number, loop: boolean) => void;
      // VPN
      vpnConnect?: (configJson: string) => void;
      vpnDisconnect?: () => void;
      vpnGetStatus?: () => string;
      // Wi-Fi widget
      getWifiWidgetConfig?: () => string;
      setWifiWidgetConfig?: (json: string) => boolean;
      refreshWifiWidget?: () => boolean;
      openMockLocationSettings?: () => void;
      reverseGeocode?: (lat: number, lng: number) => string;
    };
    __MANDALA_NATIVE__?: boolean;
  }
}

const hasAndroid = () => typeof window !== 'undefined' && !!window.AndroidMandala;
export const isNativeAndroid = () => hasAndroid();
export const isTauri = () => typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI__' in window);

function safeJson<T>(s: string | undefined | null, fallback: T): T {
  if (!s) return fallback;
  try { return JSON.parse(s) as T; } catch { return fallback; }
}

export function refreshSignal() {
  if (hasAndroid() && window.AndroidMandala?.refreshSignal) return window.AndroidMandala.refreshSignal();
}

export async function getSignalInfo(): Promise<SignalInfo> {
  if (hasAndroid() && window.AndroidMandala?.getSignalInfo) {
    return safeJson(window.AndroidMandala.getSignalInfo(), defaultSignal);
  }
  return { ...defaultSignal };
}

export async function getInstalledApps(): Promise<AppInfo[]> {
  if (hasAndroid() && window.AndroidMandala?.getInstalledApps) {
    return safeJson(window.AndroidMandala.getInstalledApps(), []);
  }
  return [];
}

export async function getWifiScan(): Promise<WifiNetwork[]> {
  if (hasAndroid() && window.AndroidMandala?.getWifiScan) {
    return safeJson(window.AndroidMandala.getWifiScan(), []);
  }
  return [];
}

export async function getDeviceSnapshot(): Promise<DeviceSnapshot> {
  if (hasAndroid() && window.AndroidMandala?.getDeviceSnapshot) {
    return safeJson(window.AndroidMandala.getDeviceSnapshot(), fallbackDevice());
  }
  return fallbackDevice();
}

function fallbackDevice(): DeviceSnapshot {
  return {
    available: false,
    model: 'Tidak tersedia', brand: 'Tidak tersedia', manufacturer: 'Tidak tersedia',
    device: 'Tidak tersedia', product: 'Tidak tersedia', hardware: 'Tidak tersedia',
    board: 'Tidak tersedia', androidVersion: 'Tidak tersedia', sdkInt: 0, securityPatch: 'Tidak tersedia',
    buildId: 'Tidak tersedia', fingerprint: 'Tidak tersedia',
    supportedAbis: [], uptime: 'Tidak tersedia',
    kernelVersion: 'Tidak tersedia', bootloader: 'Tidak tersedia', javaVm: 'Tidak tersedia', selinux: 'Tidak tersedia',
    screenResolution: 'Tidak tersedia', refreshRate: 'Tidak tersedia', density: 'Tidak tersedia',
    totalRam: 'Tidak tersedia', usedRam: 'Tidak tersedia', availRam: 'Tidak tersedia',
    totalStorage: 'Tidak tersedia', usedStorage: 'Tidak tersedia', availStorage: 'Tidak tersedia',
    cpuModel: 'Tidak tersedia', cpuVendor: 'Tidak tersedia', cpuArchitecture: 'Tidak tersedia', cpuTopology: 'Tidak tersedia',
    cpuProcess: 'Tidak tersedia', cpuRevision: 'Tidak tersedia', cpuMinFreq: 'Tidak tersedia', cpuMaxFreq: 'Tidak tersedia', cpuGovernor: 'Tidak tersedia',
    cpuCores: 0, cpuFreqs: [],
    gpuRenderer: 'Tidak tersedia', gpuVendor: 'Tidak tersedia', gpuLoad: 'Tidak tersedia',
    battery: { level: 0, temperature: 0, voltage: 0, status: 'Unknown', health: 'Unknown', technology: 'Unknown', isCharging: false, powerSource: '-' },
    sensors: [],
    thermalZones: [],
  };
}

export function openNetworkSettings() {
  if (hasAndroid() && window.AndroidMandala?.openNetworkSettings) return window.AndroidMandala.openNetworkSettings();
  showAlert('Pengaturan Seluler hanya tersedia di perangkat Android.', { title: 'Tidak Tersedia' });
}
export function openWifiSettings() {
  if (hasAndroid() && window.AndroidMandala?.openWifiSettings) return window.AndroidMandala.openWifiSettings();
  showAlert('Pengaturan Wi-Fi hanya tersedia di perangkat Android.', { title: 'Tidak Tersedia' });
}
export function openWifiPanel(): boolean {
  if (hasAndroid() && window.AndroidMandala?.openWifiPanel) {
    window.AndroidMandala.openWifiPanel();
    return true;
  }
  showAlert('Panel Wi-Fi sistem hanya tersedia di perangkat Android.', { title: 'Tidak Tersedia' });
  return false;
}

// ─── Wi-Fi Recovery & Diagnostics (native Android, inspired by wifi.py recovery) ───
export interface WifiRecoveryInfo {
  wifiEnabled: boolean;
  airplaneMode: boolean;
  connectedWifi: boolean;
  connectedCellular: boolean;
  internetCapable: boolean;
  validated: boolean;
  captivePortal: boolean;
  metered: boolean;
  activeTransport: string;
  ssid: string;
  bssid: string;
  rssi: number;
  linkSpeed: number;
  frequency: number;
  channel: number;
  ipAddresses: string[];
  gateway: string;
  dnsServers: string[];
  interfaceName: string;
  domains: string;
  mobileDataEnabled: boolean;
  locationPermission: boolean;
  sdkInt: number;
  timestamp: number;
  error?: string;
}

export interface WifiRecoveryActionResult {
  ok: boolean;
  message: string;
}

export function isWifiRecoveryNative(): boolean {
  return hasAndroid() && !!window.AndroidMandala?.getWifiRecoveryInfo;
}

export function getWifiRecoveryInfo(): WifiRecoveryInfo | null {
  if (!hasAndroid() || !window.AndroidMandala?.getWifiRecoveryInfo) return null;
  const raw = safeJson<Partial<WifiRecoveryInfo> | null>(window.AndroidMandala.getWifiRecoveryInfo(), null);
  if (!raw) return null;
  if (raw.error) {
    return {
      wifiEnabled: false, airplaneMode: false, connectedWifi: false, connectedCellular: false,
      internetCapable: false, validated: false, captivePortal: false, metered: false,
      activeTransport: 'none', ssid: '', bssid: '', rssi: -127, linkSpeed: 0, frequency: 0, channel: 0,
      ipAddresses: [], gateway: '', dnsServers: [], interfaceName: '', domains: '',
      mobileDataEnabled: false, locationPermission: false, sdkInt: 0, timestamp: Date.now(),
      error: String(raw.error),
    };
  }
  return {
    wifiEnabled: !!raw.wifiEnabled,
    airplaneMode: !!raw.airplaneMode,
    connectedWifi: !!raw.connectedWifi,
    connectedCellular: !!raw.connectedCellular,
    internetCapable: !!raw.internetCapable,
    validated: !!raw.validated,
    captivePortal: !!raw.captivePortal,
    metered: !!raw.metered,
    activeTransport: String(raw.activeTransport || 'none'),
    ssid: String(raw.ssid || ''),
    bssid: String(raw.bssid || ''),
    rssi: Number.isFinite(Number(raw.rssi)) ? Number(raw.rssi) : -127,
    linkSpeed: Number(raw.linkSpeed) || 0,
    frequency: Number(raw.frequency) || 0,
    channel: Number(raw.channel) || 0,
    ipAddresses: Array.isArray(raw.ipAddresses) ? raw.ipAddresses.map(String) : [],
    gateway: String(raw.gateway || ''),
    dnsServers: Array.isArray(raw.dnsServers) ? raw.dnsServers.map(String) : [],
    interfaceName: String(raw.interfaceName || ''),
    domains: String(raw.domains || ''),
    mobileDataEnabled: !!raw.mobileDataEnabled,
    locationPermission: !!raw.locationPermission,
    sdkInt: Number(raw.sdkInt) || 0,
    timestamp: Number(raw.timestamp) || Date.now(),
  };
}

export function setWifiEnabledNative(enabled: boolean): WifiRecoveryActionResult {
  if (hasAndroid() && window.AndroidMandala?.setWifiEnabled) {
    return safeJson<WifiRecoveryActionResult>(
      window.AndroidMandala.setWifiEnabled(enabled),
      { ok: false, message: 'Respons native tidak valid.' },
    );
  }
  return { ok: false, message: 'Kontrol Wi-Fi native hanya tersedia di perangkat Android.' };
}

export function reconnectWifiNative(): WifiRecoveryActionResult {
  if (hasAndroid() && window.AndroidMandala?.reconnectWifi) {
    return safeJson<WifiRecoveryActionResult>(
      window.AndroidMandala.reconnectWifi(),
      { ok: false, message: 'Respons native tidak valid.' },
    );
  }
  return { ok: false, message: 'Sambung ulang Wi-Fi native hanya tersedia di perangkat Android.' };
}
export function openRadioInfo() {
  if (hasAndroid() && window.AndroidMandala?.openRadioInfo) return window.AndroidMandala.openRadioInfo();
  showAlert('Menu Radio Info hanya tersedia di perangkat Android. Buka Settings > Network > Mobile Network di perangkat Anda.', { title: 'Tidak Tersedia' });
}
export function openBatterySettings() {
  if (hasAndroid() && window.AndroidMandala?.openBatterySettings) return window.AndroidMandala.openBatterySettings();
  showAlert('Pengaturan Baterai hanya tersedia di perangkat Android.', { title: 'Tidak Tersedia' });
}
export function requestCallScreenRole() {
  if (hasAndroid() && window.AndroidMandala?.requestCallScreenRole) return window.AndroidMandala.requestCallScreenRole();
  showAlert('Peran Call Screening hanya tersedia di Android (Android 10+).', { title: 'Tidak Tersedia' });
}
export function isCallScreenRoleHeld(): boolean {
  if (hasAndroid() && window.AndroidMandala?.isCallScreenRoleHeld) return !!window.AndroidMandala.isCallScreenRoleHeld();
  return false;
}
export function canDrawOverlays(): boolean {
  if (hasAndroid() && window.AndroidMandala?.canDrawOverlays) return !!window.AndroidMandala.canDrawOverlays();
  return false;
}
export function pickContact() {
  if (hasAndroid() && window.AndroidMandala?.pickContact) return window.AndroidMandala.pickContact();
  showAlert('Pemilih Kontak hanya tersedia di perangkat Android.', { title: 'Tidak Tersedia' });
}
export function startFirewall() { if (hasAndroid() && window.AndroidMandala?.startFirewall) return window.AndroidMandala.startFirewall(); }
export function stopFirewall() { if (hasAndroid() && window.AndroidMandala?.stopFirewall) return window.AndroidMandala.stopFirewall(); }
export function isFirewallRunning(): boolean { if (hasAndroid() && window.AndroidMandala?.isFirewallRunning) return !!window.AndroidMandala.isFirewallRunning(); return false; }
export function setFirewallApps(wifi: string[], cell: string[]) { if (hasAndroid() && window.AndroidMandala?.setFirewallApps) return window.AndroidMandala.setFirewallApps(JSON.stringify(wifi), JSON.stringify(cell)); }
export function setKillSwitch(enabled: boolean) { if (hasAndroid() && window.AndroidMandala?.setKillSwitch) return window.AndroidMandala.setKillSwitch(enabled); }
export function getBlockedDataStats(): Record<string, number> { if (hasAndroid() && window.AndroidMandala?.getBlockedDataStats) return safeJson(window.AndroidMandala.getBlockedDataStats(), {}); return {}; }
export function clearBlockedDataStats() { if (hasAndroid() && window.AndroidMandala?.clearBlockedDataStats) return window.AndroidMandala.clearBlockedDataStats(); }
export function getBlockedAttempts(): BlockedAttempt[] { if (hasAndroid() && window.AndroidMandala?.getBlockedAttempts) return safeJson(window.AndroidMandala.getBlockedAttempts(), []); return []; }
export function clearBlockedAttempts() { if (hasAndroid() && window.AndroidMandala?.clearBlockedAttempts) return window.AndroidMandala.clearBlockedAttempts(); }
export function startRedialer(number: string, delay: number, ring: number, max: number): boolean {
  if (!hasAndroid() || !window.AndroidMandala?.startRedialer) return false;
  window.AndroidMandala.startRedialer(number, delay, ring, max);
  return true;
}
export function toggleRedialerPause() { if (hasAndroid() && window.AndroidMandala?.toggleRedialerPause) return window.AndroidMandala.toggleRedialerPause(); }
export function stopRedialer() { if (hasAndroid() && window.AndroidMandala?.stopRedialer) return window.AndroidMandala.stopRedialer(); }
export function getRedialerState() { if (hasAndroid() && window.AndroidMandala?.getRedialerState) return safeJson(window.AndroidMandala.getRedialerState(), null as any); return null; }
export function openOverlaySettings() { if (hasAndroid() && window.AndroidMandala?.openOverlaySettings) return window.AndroidMandala.openOverlaySettings(); }
export function openAppSettings() { if (hasAndroid() && window.AndroidMandala?.openAppSettings) return window.AndroidMandala.openAppSettings(); }
export function setCallBlocking(enabled: boolean, mode: number) { if (hasAndroid() && window.AndroidMandala?.setCallBlocking) return window.AndroidMandala.setCallBlocking(enabled, mode); }
export function getBlockedCalls(): BlockedCall[] { if (hasAndroid() && window.AndroidMandala?.getBlockedCalls) return safeJson(window.AndroidMandala.getBlockedCalls(), []); return []; }
export function clearBlockedCallsNative() { if (hasAndroid() && window.AndroidMandala?.clearBlockedCalls) return window.AndroidMandala.clearBlockedCalls(); }
export function getNetworkMode(): string { if (hasAndroid() && window.AndroidMandala?.getNetworkMode) return window.AndroidMandala.getNetworkMode() || 'Tidak tersedia'; return '• SIM 1: Mode preview web (buka di Android untuk membaca pengaturan sistem)'; }
export function hasPermission(perm: string): boolean { if (hasAndroid() && window.AndroidMandala?.hasPermission) return !!window.AndroidMandala.hasPermission(perm); return false; }
export function requestPhonePermission() { if (hasAndroid() && window.AndroidMandala?.requestPhonePermission) return window.AndroidMandala.requestPhonePermission(); }
export function requestLocationPermission() { if (hasAndroid() && window.AndroidMandala?.requestLocationPermission) return window.AndroidMandala.requestLocationPermission(); }
export function requestNotificationPermission() { if (hasAndroid() && window.AndroidMandala?.requestNotificationPermission) return window.AndroidMandala.requestNotificationPermission(); }
export function getPendingTab(): number { if (hasAndroid() && window.AndroidMandala?.getPendingTab) return window.AndroidMandala.getPendingTab(); return -1; }
export function setAmoledThemeNative(enabled: boolean) { if (hasAndroid() && window.AndroidMandala?.setAmoledTheme) return window.AndroidMandala.setAmoledTheme(enabled); }
export function shareText(text: string) {
  if (hasAndroid() && window.AndroidMandala?.shareText) return window.AndroidMandala.shareText(text);
  if (navigator.share) { navigator.share({ text }).catch(() => {}); return; }
  try { navigator.clipboard.writeText(text); } catch {}
}

export function saveImageBase64(fileName: string, dataUrl: string): { ok: boolean; message: string } {
  if (hasAndroid() && window.AndroidMandala?.saveImageBase64) {
    return safeJson(window.AndroidMandala.saveImageBase64(fileName, dataUrl), { ok: false, message: 'Gagal menyimpan.' });
  }
  // browser fallback
  try {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = fileName;
    a.click();
    return { ok: true, message: 'Gambar diunduh.' };
  } catch (e: any) {
    return { ok: false, message: e?.message || 'Gagal menyimpan gambar.' };
  }
}

// --- Mock Location (Native Android bridge) ---
export function startMockLocationNative(lat: number, lng: number, speedKmh: number): boolean {
  if (hasAndroid() && window.AndroidMandala?.startMockLocation) {
    window.AndroidMandala.startMockLocation(lat, lng, speedKmh);
    return true;
  }
  return false;
}
export function stopMockLocationNative(): boolean {
  if (hasAndroid() && window.AndroidMandala?.stopMockLocation) {
    window.AndroidMandala.stopMockLocation();
    return true;
  }
  return false;
}
export function updateMockLocationNative(lat: number, lng: number, speedKmh: number, bearing: number): boolean {
  if (hasAndroid() && window.AndroidMandala?.updateMockLocation) {
    window.AndroidMandala.updateMockLocation(lat, lng, speedKmh, bearing);
    return true;
  }
  return false;
}
export function isMockLocationRunningNative(): boolean {
  if (hasAndroid() && window.AndroidMandala?.isMockLocationRunning) return !!window.AndroidMandala.isMockLocationRunning();
  return false;
}

export interface MockLocationNativeStatus {
  isRunning: boolean;
  lat: number;
  lng: number;
  speedKmh: number;
  bearing: number;
  error?: string | null;
}

export function getMockLocationStatusNative(): MockLocationNativeStatus | null {
  if (hasAndroid() && window.AndroidMandala?.getMockLocationStatus) {
    return safeJson(window.AndroidMandala.getMockLocationStatus(), null);
  }
  return null;
}
export function setMockRouteNative(route: Array<{lat:number;lng:number}>, speedKmh: number, loop: boolean): boolean {
  if (hasAndroid() && window.AndroidMandala?.setMockRoute) {
    window.AndroidMandala.setMockRoute(JSON.stringify(route), speedKmh, loop);
    return true;
  }
  return false;
}
export function openMockLocationSettingsNative(): boolean {
  if (hasAndroid() && window.AndroidMandala?.openMockLocationSettings) {
    window.AndroidMandala.openMockLocationSettings();
    return true;
  }
  return false;
}

export async function reverseGeocode(lat: number, lng: number): Promise<{ ok: boolean; display: string; line?: string; short?: string; error?: string }> {
  if (hasAndroid() && window.AndroidMandala?.reverseGeocode) {
    return safeJson(window.AndroidMandala.reverseGeocode(lat, lng), { ok: false, display: '' });
  }
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`, { headers: { 'Accept': 'application/json' } });
    const j = await r.json();
    const display = String(j?.display_name || '').trim();
    return { ok: !!display, display, line: display, short: display };
  } catch (e: any) {
    return { ok: false, display: '', error: e?.message || String(e) };
  }
}


// ─── VPN ───────────────────────────────────────────────
export interface VpnNativeStatus {
  running: boolean;
  state: 'disconnected' | 'connecting' | 'connected' | 'error';
  profileName: string;
  server: string;
  startedAt: number;
  rxBytes: number;
  txBytes: number;
  durationSec: number;
  message: string;
}

const defaultVpnStatus: VpnNativeStatus = {
  running: false, state: 'disconnected', profileName: '', server: '', startedAt: 0, rxBytes: 0, txBytes: 0, durationSec: 0, message: 'VPN belum terhubung.'
};

export function vpnConnect(config: { name: string; server: string; port: number; proto: 'udp' | 'tcp'; username?: string; password?: string; config?: string }) {
  if (hasAndroid() && window.AndroidMandala?.vpnConnect) return window.AndroidMandala.vpnConnect(JSON.stringify(config));
  showAlert('VPN native hanya tersedia di build Android Mandala Net. Profil tetap bisa disimpan dan dikelola di mode ini.', { title: 'Mode Demo VPN' });
}

export function vpnDisconnect() {
  if (hasAndroid() && window.AndroidMandala?.vpnDisconnect) return window.AndroidMandala.vpnDisconnect();
}

export function vpnGetStatus(): VpnNativeStatus {
  if (hasAndroid() && window.AndroidMandala?.vpnGetStatus) {
    try { return { ...defaultVpnStatus, ...JSON.parse(window.AndroidMandala.vpnGetStatus()) }; } catch {}
  }
  return defaultVpnStatus;
}


export function setSystemBarTheme(dark: boolean) {
  if (hasAndroid() && window.AndroidMandala?.setSystemBarTheme) return window.AndroidMandala.setSystemBarTheme(dark);
}


export function openDeveloperOptions() {
  if (hasAndroid() && window.AndroidMandala?.openDeveloperOptions) return window.AndroidMandala.openDeveloperOptions();
}

export function openLocationSettings() {
  if (hasAndroid() && window.AndroidMandala?.openLocationSettings) return window.AndroidMandala.openLocationSettings();
}


export function getAppIcon(packageName: string): string {
  if (hasAndroid() && window.AndroidMandala?.getAppIcon) return window.AndroidMandala.getAppIcon(packageName) || '';
  return '';
}


export function getWifiWidgetConfig(): WifiWidgetConfig {
  if (hasAndroid() && window.AndroidMandala?.getWifiWidgetConfig) {
    return normalizeWifiWidgetConfig(safeJson(window.AndroidMandala.getWifiWidgetConfig(), {}));
  }
  try {
    return normalizeWifiWidgetConfig(JSON.parse(localStorage.getItem(WIFI_WIDGET_PREVIEW_KEY) || 'null') || defaultWifiWidgetConfig);
  } catch {
    return { ...defaultWifiWidgetConfig };
  }
}

export function setWifiWidgetConfig(config: WifiWidgetConfig): boolean {
  const normalized = normalizeWifiWidgetConfig(config);
  if (hasAndroid() && window.AndroidMandala?.setWifiWidgetConfig) {
    try { return !!window.AndroidMandala.setWifiWidgetConfig(JSON.stringify(normalized)); } catch { return false; }
  }
  try { localStorage.setItem(WIFI_WIDGET_PREVIEW_KEY, JSON.stringify(normalized)); } catch { /* ignore */ }
  return true;
}

export function refreshWifiWidget(): boolean {
  if (hasAndroid() && window.AndroidMandala?.refreshWifiWidget) {
    try { return !!window.AndroidMandala.refreshWifiWidget(); } catch { return false; }
  }
  return false;
}
