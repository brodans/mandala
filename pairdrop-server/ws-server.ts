import { WebSocketServer, WebSocket } from "ws";
import crypto from "crypto";
import type http from "http";
import type { IncomingMessage } from "http";
import Peer from "./peer.js";
import { hasher, randomizer } from "./helper.js";
import type { PairDropConfig, RoomType, WsMessage } from "./types.js";

interface RoomSecretsEntry { roomSecret: string; creator: Peer }
interface KeepAliveEntry { timer: ReturnType<typeof setTimeout> | null; lastBeat: number }

export default class PairDropWsServer {
  private conf: PairDropConfig;
  private rooms: Record<string, Record<string, Peer>> = {};
  private roomSecrets: Record<string, RoomSecretsEntry> = {};
  private keepAliveTimers: Record<string, KeepAliveEntry> = {};
  private wss: WebSocketServer;

  constructor(server: http.Server, conf: PairDropConfig) {
    this.conf = conf;
    this.wss = new WebSocketServer({ server });
    this.wss.on('connection', (socket: WebSocket, request: IncomingMessage) =>
      this.onConnection(new Peer(socket, request, conf))
    );
  }

  private onConnection(peer: Peer): void {
    peer.socket.on('message', (message: WebSocket.RawData) => this.onMessage(peer, message.toString()));
    peer.socket.on('error', (e) => console.error('[pairdrop ws] socket error', e));
    peer.socket.on('close', () => this.onDisconnect(peer));

    this.keepAlive(peer);

    this.send(peer, {
      type: 'ws-config',
      wsConfig: { rtcConfig: this.conf.rtcConfig, wsFallback: this.conf.wsFallback }
    });

    this.send(peer, {
      type: 'display-name',
      displayName: peer.name.displayName,
      deviceName: peer.name.deviceName,
      peerId: peer.id,
      peerIdHash: hasher.hashCodeSalted(peer.id)
    });
  }

  private onMessage(sender: Peer, message: string): void {
    let msg: WsMessage;
    try {
      msg = JSON.parse(message);
    } catch {
      console.warn("WS: Received JSON is malformed");
      return;
    }

    switch (msg.type) {
      case 'disconnect':
        this.onDisconnect(sender);
        break;
      case 'pong':
        this.setKeepAliveTimerToNow(sender);
        break;
      case 'join-ip-room':
        this.joinIpRoom(sender);
        break;
      case 'room-secrets':
        this.onRoomSecrets(sender, msg);
        break;
      case 'room-secrets-deleted':
        this.onRoomSecretsDeleted(sender, msg);
        break;
      case 'pair-device-initiate':
        this.onPairDeviceInitiate(sender);
        break;
      case 'pair-device-join':
        this.onPairDeviceJoin(sender, msg);
        break;
      case 'pair-device-cancel':
        this.onPairDeviceCancel(sender);
        break;
      case 'regenerate-room-secret':
        this.onRegenerateRoomSecret(sender, msg);
        break;
      case 'create-public-room':
        this.onCreatePublicRoom(sender);
        break;
      case 'join-public-room':
        this.onJoinPublicRoom(sender, msg);
        break;
      case 'leave-public-room':
        this.onLeavePublicRoom(sender);
        break;
      case 'signal':
        this.signalAndRelay(sender, msg);
        break;
      case 'request':
      case 'header':
      case 'partition':
      case 'partition-received':
      case 'progress':
      case 'files-transfer-response':
      case 'file-transfer-complete':
      case 'message-transfer-complete':
      case 'text':
      case 'display-name-changed':
      case 'ws-chunk':
        if (this.conf.wsFallback) {
          this.signalAndRelay(sender, msg);
        } else {
          console.log("Websocket fallback is not activated on this instance.");
        }
        break;
      default:
        // ignore unknown
        break;
    }
  }

  private signalAndRelay(sender: Peer, message: WsMessage): void {
    const room = message.roomType === 'ip' ? sender.ip : (message.roomId as string);
    if (message.to && Peer.isValidUuid(message.to as string) && this.rooms[room]) {
      const recipient = this.rooms[room][message.to as string];
      if (!recipient) return;
      delete message.to;
      message.sender = { id: sender.id, rtcSupported: sender.rtcSupported };
      this.send(recipient, message);
    }
  }

  private onDisconnect(sender: Peer): void {
    this.disconnect(sender);
  }

  private disconnect(sender: Peer): void {
    this.removePairKey(sender.pairKey);
    sender.pairKey = null;

    this.cancelKeepAlive(sender);
    delete this.keepAliveTimers[sender.id];

    this.leaveIpRoom(sender, true);
    this.leaveAllSecretRooms(sender, true);
    this.leavePublicRoom(sender, true);

    try { sender.socket.terminate(); } catch { /* noop */ }
  }

  private onRoomSecrets(sender: Peer, message: WsMessage): void {
    const secrets = message.roomSecrets as unknown;
    if (!Array.isArray(secrets)) return;
    const roomSecrets = secrets.filter((s): s is string => typeof s === 'string' && /^[\x00-\x7F]{64,256}$/.test(s));
    if (!roomSecrets.length) return;
    this.joinSecretRooms(sender, roomSecrets);
  }

  private onRoomSecretsDeleted(_sender: Peer, message: WsMessage): void {
    const secrets = (message.roomSecrets as string[]) ?? [];
    for (let i = 0; i < secrets.length; i++) {
      this.deleteSecretRoom(secrets[i]);
    }
  }

  private deleteSecretRoom(roomSecret: string): void {
    const room = this.rooms[roomSecret];
    if (!room) return;
    for (const peerId in room) {
      const peer = room[peerId];
      this.leaveSecretRoom(peer, roomSecret, true);
      this.send(peer, { type: 'secret-room-deleted', roomSecret });
    }
  }

  private onPairDeviceInitiate(sender: Peer): void {
    const roomSecret = randomizer.getRandomString(256);
    const pairKey = this.createPairKey(sender, roomSecret);
    if (sender.pairKey) this.removePairKey(sender.pairKey);
    sender.pairKey = pairKey;
    this.send(sender, { type: 'pair-device-initiated', roomSecret, pairKey });
    this.joinSecretRoom(sender, roomSecret);
  }

  private onPairDeviceJoin(sender: Peer, message: WsMessage): void {
    if (sender.rateLimitReached()) {
      this.send(sender, { type: 'join-key-rate-limit' });
      return;
    }
    const pairKey = message.pairKey as string;
    if (!this.roomSecrets[pairKey] || sender.id === this.roomSecrets[pairKey].creator.id) {
      this.send(sender, { type: 'pair-device-join-key-invalid' });
      return;
    }
    const roomSecret = this.roomSecrets[pairKey].roomSecret;
    const creator = this.roomSecrets[pairKey].creator;
    this.removePairKey(pairKey);
    this.send(sender, { type: 'pair-device-joined', roomSecret, peerId: creator.id });
    this.send(creator, { type: 'pair-device-joined', roomSecret, peerId: sender.id });
    this.joinSecretRoom(sender, roomSecret);
    this.removePairKey(sender.pairKey);
  }

  private onPairDeviceCancel(sender: Peer): void {
    const pairKey = sender.pairKey;
    if (!pairKey) return;
    this.removePairKey(pairKey);
    this.send(sender, { type: 'pair-device-canceled', pairKey });
  }

  private onCreatePublicRoom(sender: Peer): void {
    let publicRoomId = randomizer.getRandomString(5, true).toLowerCase();
    // ensure unique-ish
    while (this.rooms[publicRoomId]) {
      publicRoomId = randomizer.getRandomString(5, true).toLowerCase();
    }
    this.send(sender, { type: 'public-room-created', roomId: publicRoomId });
    this.joinPublicRoom(sender, publicRoomId);
  }

  private onJoinPublicRoom(sender: Peer, message: WsMessage): void {
    if (sender.rateLimitReached()) {
      this.send(sender, { type: 'join-key-rate-limit' });
      return;
    }
    const publicRoomId = String(message.publicRoomId ?? '').toLowerCase();
    if (!publicRoomId) return;
    if (!this.rooms[publicRoomId] && !message.createIfInvalid) {
      this.send(sender, { type: 'public-room-id-invalid', publicRoomId });
      return;
    }
    this.leavePublicRoom(sender);
    this.joinPublicRoom(sender, publicRoomId);
  }

  private onLeavePublicRoom(sender: Peer): void {
    this.leavePublicRoom(sender, true);
    this.send(sender, { type: 'public-room-left' });
  }

  private onRegenerateRoomSecret(sender: Peer, message: WsMessage): void {
    const oldRoomSecret = message.roomSecret as string;
    const newRoomSecret = randomizer.getRandomString(256);
    const room = this.rooms[oldRoomSecret];
    if (room) {
      for (const peerId in room) {
        const peer = room[peerId];
        this.send(peer, { type: 'room-secret-regenerated', oldRoomSecret, newRoomSecret });
        peer.removeRoomSecret(oldRoomSecret);
      }
      delete this.rooms[oldRoomSecret];
    }
  }

  private createPairKey(creator: Peer, roomSecret: string): string {
    let pairKey: string;
    do {
      pairKey = crypto.randomInt(1000000, 1999999).toString().substring(1);
    } while (pairKey in this.roomSecrets);
    this.roomSecrets[pairKey] = { roomSecret, creator };
    return pairKey;
  }

  private removePairKey(pairKey: string | null): void {
    if (!pairKey) return;
    if (pairKey in this.roomSecrets) {
      this.roomSecrets[pairKey].creator.pairKey = null;
      delete this.roomSecrets[pairKey];
    }
  }

  private joinIpRoom(peer: Peer): void {
    this.joinRoom(peer, 'ip', peer.ip);
  }

  private joinSecretRoom(peer: Peer, roomSecret: string): void {
    this.joinRoom(peer, 'secret', roomSecret);
    peer.addRoomSecret(roomSecret);
  }

  private joinPublicRoom(peer: Peer, publicRoomId: string): void {
    this.leavePublicRoom(peer);
    this.joinRoom(peer, 'public-id', publicRoomId);
    peer.publicRoomId = publicRoomId;
  }

  private joinRoom(peer: Peer, roomType: RoomType, roomId: string): void {
    if (this.rooms[roomId] && this.rooms[roomId][peer.id]) {
      this.leaveRoom(peer, roomType, roomId);
    }
    if (!this.rooms[roomId]) this.rooms[roomId] = {};
    this.notifyPeers(peer, roomType, roomId);
    this.rooms[roomId][peer.id] = peer;
  }

  private leaveIpRoom(peer: Peer, disconnect = false): void {
    this.leaveRoom(peer, 'ip', peer.ip, disconnect);
  }

  private leaveSecretRoom(peer: Peer, roomSecret: string, disconnect = false): void {
    this.leaveRoom(peer, 'secret', roomSecret, disconnect);
    peer.removeRoomSecret(roomSecret);
  }

  private leavePublicRoom(peer: Peer, disconnect = false): void {
    if (!peer.publicRoomId) return;
    this.leaveRoom(peer, 'public-id', peer.publicRoomId, disconnect);
    peer.publicRoomId = null;
  }

  private leaveRoom(peer: Peer, roomType: RoomType, roomId: string, disconnect = false): void {
    if (!this.rooms[roomId] || !this.rooms[roomId][peer.id]) return;
    delete this.rooms[roomId][peer.id];
    if (!Object.keys(this.rooms[roomId]).length) {
      delete this.rooms[roomId];
      return;
    }
    for (const otherPeerId in this.rooms[roomId]) {
      const otherPeer = this.rooms[roomId][otherPeerId];
      this.send(otherPeer, { type: 'peer-left', peerId: peer.id, roomType, roomId, disconnect });
    }
  }

  private notifyPeers(peer: Peer, roomType: RoomType, roomId: string): void {
    if (!this.rooms[roomId]) return;
    for (const otherPeerId in this.rooms[roomId]) {
      if (otherPeerId === peer.id) continue;
      const otherPeer = this.rooms[roomId][otherPeerId];
      this.send(otherPeer, { type: 'peer-joined', peer: peer.getInfo(), roomType, roomId });
    }
    const otherPeers = [];
    for (const otherPeerId in this.rooms[roomId]) {
      if (otherPeerId === peer.id) continue;
      otherPeers.push(this.rooms[roomId][otherPeerId].getInfo());
    }
    this.send(peer, { type: 'peers', peers: otherPeers, roomType, roomId });
  }

  private joinSecretRooms(peer: Peer, roomSecrets: string[]): void {
    for (let i = 0; i < roomSecrets.length; i++) this.joinSecretRoom(peer, roomSecrets[i]);
  }

  private leaveAllSecretRooms(peer: Peer, disconnect = false): void {
    for (let i = 0; i < peer.roomSecrets.length; i++) {
      this.leaveSecretRoom(peer, peer.roomSecrets[i], disconnect);
    }
  }

  private send(peer: Peer | undefined, message: WsMessage): void {
    if (!peer) return;
    if (peer.socket.readyState !== WebSocket.OPEN) return;
    try {
      peer.socket.send(JSON.stringify(message));
    } catch (e) {
      console.error('[pairdrop] send failed', e);
    }
  }

  private keepAlive(peer: Peer): void {
    this.cancelKeepAlive(peer);
    const timeout = 1000;
    if (!this.keepAliveTimers[peer.id]) {
      this.keepAliveTimers[peer.id] = { timer: null, lastBeat: Date.now() };
    }
    if (Date.now() - this.keepAliveTimers[peer.id].lastBeat > 5 * timeout) {
      this.disconnect(peer);
      return;
    }
    this.send(peer, { type: 'ping' });
    this.keepAliveTimers[peer.id].timer = setTimeout(() => this.keepAlive(peer), timeout);
  }

  private cancelKeepAlive(peer: Peer): void {
    const entry = this.keepAliveTimers[peer.id];
    if (entry?.timer) clearTimeout(entry.timer);
  }

  private setKeepAliveTimerToNow(peer: Peer): void {
    const entry = this.keepAliveTimers[peer.id];
    if (entry) entry.lastBeat = Date.now();
  }
}
