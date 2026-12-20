export type TabId = 'signal' | 'force' | 'call' | 'redial' | 'speed' | 'vpn' | 'firewall' | 'device' | 'location' | 'camera' | 'logs' | 'send';

export interface SignalInfo {
  dbm: number;
  asu: number;
  qualityPercent: number;
  levelDescription: string;
  networkType: string;
  carrierName: string;

  isWifiConnected: boolean;
  wifiSsid: string;
  wifiBssid: string;
  wifiDbm: number;
  wifiLinkSpeed: number;
  wifiFrequency: number;
  wifiChannel: number;
  wifiIp: string;
  wifiMac: string;

  sim1Carrier: string;
  sim1Dbm: number;
  sim1NetworkType: string;
  sim1Band: string;
  sim1FreqRange: string;
  sim1Cid: number;
  sim1Pci: number;
  sim1Enb: number;
  sim1LacTac: number;
  sim1Mcc: string;
  sim1Mnc: string;
  sim1Arfcn: number;

  sim2Carrier: string;
  sim2Dbm: number;
  sim2NetworkType: string;
  sim2Band: string;
  sim2FreqRange: string;
  sim2Cid: number;
  sim2Pci: number;
  sim2Enb: number;
  sim2LacTac: number;
  sim2Mcc: string;
  sim2Mnc: string;
  sim2Arfcn: number;

  isDualSim: boolean;
  activeSimSlot: number;
  towers: TowerInfo[];
  cellHistory: number[];
  wifiHistory: number[];
}

export interface TowerInfo {
  type: string;
  cid: number;
  lacTac: number;
  pci: number;
  dbm: number;
  isServing: boolean;
}

export interface BlockedCall {
  id: string;
  phoneNumber: string;
  timestamp: number;
  rxtype: string;
}

export interface BlockedAttempt {
  id: string;
  packageName: string;
  appName: string;
  timestamp: number;
  bytes?: number;
}

export interface AppInfo {
  name: string;
  packageName: string;
  isSystem: boolean;
  isBlockedWifi: boolean;
  isBlockedCellular: boolean;
}

export interface SpeedTestServer {
  id: string;
  name: string;
  location: string;
  host: string;
  downloadUrl: string;
  uploadUrl: string;
  custom?: boolean;
}

export interface SpeedTestConfig {
  downloadDurationSec: number;
  uploadDurationSec: number;
  downloadThreads: number;
  uploadThreads: number;
  pingCount: number;
}

export type SpeedPhase = 'idle' | 'ping' | 'download' | 'upload' | 'complete' | 'error';

export interface SpeedTestState {
  phase: SpeedPhase;
  progress: number;
  pingMs: number;
  jitterMs: number;
  packetLoss: number;
  downloadMbps: number;
  uploadMbps: number;
  currentSpeedMbps: number;
  error?: string;
  serverName?: string;
  /** Latency measured while download streams are saturating the link. */
  loadedPingMs?: number;
}

export interface RedialerState {
  status: 'IDLE' | 'CALLING' | 'WAITING_TO_REDIAL' | 'PAUSED' | 'STOPPED' | 'CALL_SUCCESS';
  callCount: number;
  countdown: number;
  targetNumber: string;
}

export interface BatteryInfo {
  level: number;
  temperature: number;
  voltage: number;
  status: string;
  health: string;
  technology: string;
  isCharging: boolean;
  powerSource?: string;
}

export interface DeviceSnapshot {
  available?: boolean;
  model: string;
  brand: string;
  manufacturer: string;
  device: string;
  product: string;
  hardware: string;
  board: string;
  androidVersion: string;
  sdkInt: number;
  securityPatch: string;
  buildId: string;
  fingerprint: string;
  supportedAbis: string[];
  uptime: string;
  kernelVersion?: string;
  bootloader?: string;
  javaVm?: string;
  selinux?: string;
  isRooted?: boolean;
  screenResolution?: string;
  refreshRate?: string;
  density?: string;
  totalRam: string;
  usedRam: string;
  availRam: string;
  totalStorage: string;
  usedStorage: string;
  availStorage: string;
  cpuModel: string;
  cpuVendor?: string;
  cpuArchitecture?: string;
  cpuTopology?: string;
  cpuProcess?: string;
  cpuRevision?: string;
  cpuMinFreq?: string;
  cpuMaxFreq?: string;
  cpuGovernor?: string;
  cpuCores: number;
  cpuFreqs: string[];
  gpuRenderer: string;
  gpuVendor: string;
  gpuLoad: string;
  battery: BatteryInfo;
  sensors: { name: string; type: string; vendor: string; maxRange: number; resolution: number }[];
  thermalZones: { name: string; temp: number }[];
}

export interface WifiNetwork {
  ssid: string;
  bssid: string;
  rssi: number;
  frequency: number;
  channel: number;
  security: string;
  bandwidth?: string;
}

export const defaultSignal: SignalInfo = {
  dbm: -127, asu: 0, qualityPercent: 0, levelDescription: 'Tidak tersedia',
  networkType: 'Tidak tersedia', carrierName: 'Tidak tersedia',
  isWifiConnected: false, wifiSsid: 'Disconnected', wifiBssid: '00:00:00:00:00:00',
  wifiDbm: -127, wifiLinkSpeed: 0, wifiFrequency: 0, wifiChannel: 0,
  wifiIp: '0.0.0.0', wifiMac: 'Unavailable',
  sim1Carrier: 'Tidak tersedia', sim1Dbm: -127, sim1NetworkType: 'Tidak tersedia', sim1Band: 'N/A', sim1FreqRange: 'N/A', sim1Cid: -1, sim1Pci: -1, sim1Enb: -1, sim1LacTac: -1, sim1Mcc: '000', sim1Mnc: '00', sim1Arfcn: -1,
  sim2Carrier: 'Tidak tersedia', sim2Dbm: -127, sim2NetworkType: 'Tidak tersedia', sim2Band: 'N/A', sim2FreqRange: 'N/A', sim2Cid: -1, sim2Pci: -1, sim2Enb: -1, sim2LacTac: -1, sim2Mcc: '000', sim2Mnc: '00', sim2Arfcn: -1,
  isDualSim: false, activeSimSlot: 0, towers: [], cellHistory: [], wifiHistory: [],
};

export interface VpnProfile {
  id: string;
  name: string;
  server: string;
  port: number;
  proto: 'udp' | 'tcp';
  username?: string;
  password?: string;
  config?: string; // raw ovpn/conf
  cipher?: string;
  dev?: string;
  remotes?: string[];
  hasAuth?: boolean;
  createdAt: number;
}

export interface VpnStatus {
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
