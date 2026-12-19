import crypto from "crypto";
import parser from "ua-parser-js";
import { animals, colors, uniqueNamesGenerator } from "unique-names-generator";
import { cyrb53, hasher } from "./helper.js";
import type { PairDropConfig, PeerInfo, PeerName } from "./types.js";
import type { IncomingMessage } from "http";
import type WebSocket from "ws";

export default class Peer {
  conf: PairDropConfig;
  socket: WebSocket;
  ip!: string;
  id!: string;
  rtcSupported!: boolean;
  name!: PeerName;
  requestRate: number;
  roomSecrets: string[];
  pairKey: string | null;
  publicRoomId: string | null;

  constructor(socket: WebSocket, request: IncomingMessage, conf: PairDropConfig) {
    this.conf = conf;
    this.socket = socket;
    this._setIP(request);
    this._setPeerId(request);
    this._setRtcSupported(request);
    this._setName(request);
    this.requestRate = 0;
    this.roomSecrets = [];
    this.pairKey = null;
    this.publicRoomId = null;
  }

  rateLimitReached(): boolean {
    if (this.requestRate >= 10) return true;
    this.requestRate += 1;
    setTimeout(() => (this.requestRate -= 1), 10000);
    return false;
  }

  private _setIP(request: IncomingMessage): void {
    const cf = request.headers['cf-connecting-ip'];
    const xff = request.headers['x-forwarded-for'];
    if (typeof cf === 'string') {
      this.ip = cf.split(/\s*,\s*/)[0];
    } else if (typeof xff === 'string') {
      this.ip = xff.split(/\s*,\s*/)[0];
    } else {
      this.ip = request.socket.remoteAddress ?? '';
    }

    if (this.ip.substring(0, 7) === "::ffff:") {
      this.ip = this.ip.substring(7);
    }

    let ipv6WasLocalized = false;
    if (this.conf.ipv6Localize && this.ip.includes(':')) {
      this.ip = this.ip.split(':', this.conf.ipv6Localize as number).join(':');
      ipv6WasLocalized = true;
    }

    if (this.conf.debugMode) {
      console.debug("----DEBUGGING-PEER-IP-START----");
      console.debug("remoteAddress:", request.socket.remoteAddress);
      console.debug("x-forwarded-for:", request.headers['x-forwarded-for']);
      console.debug("cf-connecting-ip:", request.headers['cf-connecting-ip']);
      if (ipv6WasLocalized) {
        console.debug("IPv6 client IP was localized to", this.conf.ipv6Localize, "segments");
      }
      console.debug("PairDrop uses:", this.ip);
      console.debug("IP is private:", this.ipIsPrivate(this.ip));
      console.debug("----DEBUGGING-PEER-IP-END----");
    }

    if (this.ip === '::1' || this.ipIsPrivate(this.ip)) {
      this.ip = '127.0.0.1';
    }
  }

  ipIsPrivate(ip: string): boolean {
    if (!ip.includes(":")) {
      return /^(10)\.(.*)\.(.*)\.(.*)$/.test(ip)
        || /^(172)\.(1[6-9]|2[0-9]|3[0-1])\.(.*)\.(.*)$/.test(ip)
        || /^(192)\.(168)\.(.*)\.(.*)$/.test(ip);
    }
    const firstWord = ip.split(":").find(el => !!el) ?? "";
    if (/^fe[c-f][0-f]$/.test(firstWord)) return true;
    if (/^fc[0-f]{2}$/.test(firstWord)) return true;
    if (/^fd[0-f]{2}$/.test(firstWord)) return true;
    if (firstWord === "fe80") return true;
    if (firstWord === "100") return true;
    return false;
  }

  private _setPeerId(request: IncomingMessage): void {
    const params = new URL(request.url ?? "/", "http://server").searchParams;
    const peerId = params.get('peer_id');
    const peerIdHash = params.get('peer_id_hash');
    if (peerId && Peer.isValidUuid(peerId) && this.isPeerIdHashValid(peerId, peerIdHash ?? "")) {
      this.id = peerId;
    } else {
      this.id = crypto.randomUUID();
    }
  }

  private _setRtcSupported(request: IncomingMessage): void {
    const params = new URL(request.url ?? "/", "http://server").searchParams;
    this.rtcSupported = params.get('webrtc_supported') === "true";
  }

  private _setName(req: IncomingMessage): void {
    const ua = parser(req.headers['user-agent']);
    let deviceName = '';
    if (ua.os && ua.os.name) {
      deviceName = ua.os.name.replace('Mac OS', 'Mac') + ' ';
    }
    if (ua.device.model) {
      deviceName += ua.device.model;
    } else {
      deviceName += ua.browser.name ?? '';
    }
    if (!deviceName.trim()) deviceName = 'Unknown Device';

    const displayName = uniqueNamesGenerator({
      length: 2,
      separator: ' ',
      dictionaries: [colors, animals],
      style: 'capital',
      seed: cyrb53(this.id)
    });

    this.name = {
      model: ua.device.model ?? undefined,
      os: ua.os.name ?? undefined,
      browser: ua.browser.name ?? undefined,
      type: ua.device.type ?? undefined,
      deviceName,
      displayName
    };
  }

  getInfo(): PeerInfo {
    return { id: this.id, name: this.name, rtcSupported: this.rtcSupported };
  }

  static isValidUuid(uuid: string): boolean {
    return /^([0-9]|[a-f]){8}-(([0-9]|[a-f]){4}-){3}([0-9]|[a-f]){12}$/.test(uuid);
  }

  isPeerIdHashValid(peerId: string, peerIdHash: string): boolean {
    return peerIdHash === hasher.hashCodeSalted(peerId);
  }

  addRoomSecret(roomSecret: string): void {
    if (!this.roomSecrets.includes(roomSecret)) {
      this.roomSecrets.push(roomSecret);
    }
  }

  removeRoomSecret(roomSecret: string): void {
    this.roomSecrets = this.roomSecrets.filter((s) => s !== roomSecret);
  }
}
