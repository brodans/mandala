export interface PairDropConfig {
  debugMode: boolean;
  port: number;
  wsFallback: boolean;
  rtcConfig: RTCConfig | false;
  signalingServer: string | false;
  ipv6Localize: number | false;
  rateLimit: number | false;
  buttons: ButtonsConfig;
  autoStart: boolean;
  localhostOnly: boolean;
}

export interface RTCConfig {
  sdpSemantics?: string;
  iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }>;
}

export interface ButtonsConfig {
  [key: string]: { active: string | undefined; link: string | undefined; title: string | undefined };
}

export interface PeerInfo {
  id: string;
  name: PeerName;
  rtcSupported: boolean;
}

export interface PeerName {
  model?: string;
  os?: string;
  browser?: string;
  type?: string;
  deviceName: string;
  displayName: string;
}

export type RoomType = 'ip' | 'secret' | 'public-id';

export interface WsMessage {
  type: string;
  [key: string]: unknown;
}
