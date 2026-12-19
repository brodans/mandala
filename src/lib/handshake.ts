/**
 * Offline WPA/WPA2 handshake capture analyzer & verifier.
 *
 * Native in-app port of the verification flow used by wifi.py (handshake
 * check via aircrack-ng) and Fluxion's Handshake Snooper: instead of shelling
 * out to external tools, pcap/pcapng files are parsed locally and the
 * 4-way EAPOL handshake / PMKID are verified with WebCrypto.
 *
 * No network I/O: every byte stays on the device.
 */

export type HandshakeMessage = 1 | 2 | 3 | 4;

export interface HandshakeFrame {
  message: HandshakeMessage;
  keyInfo: number;
  keyVersion: number;
  replay: string;
  nonce: string;
  mic: string;
  /** Raw EAPOL frame with the MIC field zeroed (input for MIC computation). */
  eapol: Uint8Array;
  ack: boolean;
  micFlag: boolean;
  install: boolean;
  secure: boolean;
  packetIndex: number;
  pmkid?: string;
}

export interface HandshakeEntry {
  id: string;
  bssid: string;
  sta: string;
  ssid: string;
  ssidHex: string;
  channel?: number;
  keyVersion: number;
  pmkid?: string;
  frames: HandshakeFrame[];
  m1?: HandshakeFrame;
  m2?: HandshakeFrame;
  m3?: HandshakeFrame;
  m4?: HandshakeFrame;
  /** True when M1..M4 are all present. */
  complete: boolean;
  /** True when at least one verifiable MIC/PMKID check is possible. */
  ready: boolean;
}

export interface CaptureSsid {
  bssid: string;
  ssid: string;
  channel?: number;
}

export interface CaptureAnalysis {
  format: 'pcap' | 'pcapng';
  linkType: number;
  bytes: number;
  packets: number;
  dot11Packets: number;
  encryptedDot11Packets: number;
  eapolFrames: number;
  beaconFrames: number;
  ssids: CaptureSsid[];
  entries: HandshakeEntry[];
  warnings: string[];
}

const TEXT_DECODER = new TextDecoder('utf-8', { fatal: false });

function readU16BE(b: Uint8Array, off: number): number {
  return ((b[off] << 8) | b[off + 1]) >>> 0;
}

function readU16(b: Uint8Array, off: number, le: boolean): number {
  return le ? (b[off] | (b[off + 1] << 8)) >>> 0 : readU16BE(b, off);
}

function readU32(b: Uint8Array, off: number, le: boolean): number {
  if (le) {
    return (b[off] | (b[off + 1] << 8) | (b[off + 2] << 16) | (b[off + 3] << 24)) >>> 0;
  }
  return ((b[off] << 24) | (b[off + 1] << 16) | (b[off + 2] << 8) | b[off + 3]) >>> 0;
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/[^0-9a-fA-F]/g, '');
  const out = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

function macAt(data: Uint8Array, off: number): string {
  if (off + 6 > data.length) return '';
  return Array.from(data.subarray(off, off + 6))
    .map((v) => v.toString(16).padStart(2, '0'))
    .join(':')
    .toUpperCase();
}

function isAllZero(bytes: Uint8Array): boolean {
  for (let i = 0; i < bytes.length; i++) if (bytes[i] !== 0) return false;
  return true;
}

function sanitizeSsid(bytes: Uint8Array): string {
  const raw = TEXT_DECODER.decode(bytes);
  // Strip control characters that some probe/beacon frames carry.
  return raw.replace(/[\u0000-\u001f\u007f]/g, '').trim();
}

interface ParserState {
  linkType: number;
  packets: number;
  dot11Packets: number;
  encryptedDot11Packets: number;
  eapolFrames: number;
  beaconFrames: number;
  ssids: Map<string, CaptureSsid>;
  entries: Map<string, { bssid: string; sta: string; frames: HandshakeFrame[]; pmkid?: string }>;
  warnings: string[];
  unsupportedLink: boolean;
}

function walkDot11(data: Uint8Array, linkType: number, state: ParserState): void {
  let off = 0;
  if (linkType === 127) {
    if (data.length < 8) return;
    off = data[2] | (data[3] << 8);
    if (off < 8 || off >= data.length) return;
  } else if (linkType !== 105) {
    if (!state.unsupportedLink) {
      state.unsupportedLink = true;
      state.warnings.push(`Linktype ${linkType} bukan 802.11/radiotap; paket Wi-Fi tidak dapat dianalisis.`);
    }
    return;
  }

  if (data.length - off < 24) return;
  const fc = data[off] | (data[off + 1] << 8);
  const version = fc & 0x3;
  if (version !== 0) return;
  const type = (fc >> 2) & 0x3;
  const subtype = (fc >> 4) & 0xf;
  state.dot11Packets += 1;

  // Management frames: extract SSID/channel from beacons & probe responses.
  if (type === 0) {
    if (subtype === 8 || subtype === 5) {
      state.beaconFrames += 1;
      const bssid = macAt(data, off + 16);
      if (!bssid) return;
      let pos = off + 36;
      const end = data.length;
      let ssidBytes: Uint8Array | null = null;
      let channel: number | undefined;
      while (pos + 2 <= end) {
        const id = data[pos];
        const len = data[pos + 1];
        const start = pos + 2;
        if (start + len > end) break;
        if (id === 0 && len > 0 && len <= 32) ssidBytes = data.subarray(start, start + len);
        else if (id === 3 && len >= 1) channel = data[start];
        pos = start + len;
      }
      if (ssidBytes && ssidBytes.length) {
        const ssid = sanitizeSsid(ssidBytes);
        if (ssid) {
          const existing = state.ssids.get(bssid);
          state.ssids.set(bssid, {
            bssid,
            ssid,
            channel: channel ?? existing?.channel,
          });
        }
      }
    }
    return;
  }

  if (type !== 2) return; // only data frames can carry EAPOL

  const toDS = (fc & 0x0100) !== 0;
  const fromDS = (fc & 0x0200) !== 0;
  const protectedFrame = (fc & 0x4000) !== 0;
  const order = (fc & 0x8000) !== 0;
  if (protectedFrame) {
    state.encryptedDot11Packets += 1;
    return;
  }
  if (toDS === fromDS) return; // IBSS or WDS: not a standard AP<->STA frame

  let hdrLen = 24;
  if (toDS && fromDS) hdrLen += 6;
  const isQos = (subtype & 0x8) !== 0;
  if (isQos) {
    hdrLen += 2;
    if (order) hdrLen += 4;
  }
  const llcLen = 8;
  if (off + hdrLen + llcLen + 4 > data.length) return;

  // LLC/SNAP for EAPOL: AA AA 03 00 00 00 88 8E
  const p = off + hdrLen;
  if (
    data[p] !== 0xaa || data[p + 1] !== 0xaa || data[p + 2] !== 0x03 ||
    data[p + 3] !== 0x00 || data[p + 4] !== 0x00 || data[p + 5] !== 0x00 ||
    data[p + 6] !== 0x88 || data[p + 7] !== 0x8e
  ) return;

  const eapol = p + llcLen;
  if (eapol + 4 > data.length) return;
  const eapolType = data[eapol + 1];
  if (eapolType !== 3) return; // EAPOL-Key only
  const bodyLen = readU16BE(data, eapol + 2);
  const eapolEnd = eapol + 4 + bodyLen;
  if (eapolEnd > data.length || bodyLen < 95) return;

  const base = eapol + 4;
  const keyInfo = readU16BE(data, base + 1);
  const keyVersion = keyInfo & 0x7;
  const pairwise = (keyInfo & 0x0008) !== 0;
  const install = (keyInfo & 0x0040) !== 0;
  const ack = (keyInfo & 0x0080) !== 0;
  const micFlag = (keyInfo & 0x0100) !== 0;
  const secure = (keyInfo & 0x0200) !== 0;
  const encryptedKeyData = (keyInfo & 0x1000) !== 0;
  if (!pairwise) return; // group key handshake, not part of 4-way

  if (keyInfo & 0x0c00) return; // error/request frames

  const replay = bytesToHex(data.subarray(base + 5, base + 13));
  const nonceBytes = data.subarray(base + 13, base + 45);
  const micBytes = data.subarray(base + 77, base + 93);
  const keyDataLenRaw = readU16BE(data, base + 93);
  const keyDataStart = base + 95;
  const keyDataAvailable = Math.max(0, Math.min(keyDataLenRaw, eapolEnd - keyDataStart));

  let message: HandshakeMessage | 0 = 0;
  if (ack && !micFlag) {
    if (!isAllZero(nonceBytes)) message = 1;
  } else if (ack && micFlag && install) {
    message = 3;
  } else if (!ack && micFlag) {
    if (isAllZero(nonceBytes) && keyDataAvailable === 0) message = 4;
    else if (!isAllZero(nonceBytes)) message = 2;
  }
  if (message === 0) return;

  // PMKID KDE (00-0F-AC-04) may be present in M1/M2 key data (unencrypted).
  let pmkid: string | undefined;
  if (!encryptedKeyData && keyDataAvailable > 0 && (message === 1 || message === 2)) {
    let kp = keyDataStart;
    const kend = keyDataStart + keyDataAvailable;
    while (kp + 2 <= kend) {
      const t = data[kp];
      const l = data[kp + 1];
      if (kp + 2 + l > kend) break;
      if (t === 0xdd && l >= 20) {
        const d = kp + 2;
        if (data[d] === 0x00 && data[d + 1] === 0x0f && data[d + 2] === 0xac && data[d + 3] === 0x04) {
          pmkid = bytesToHex(data.subarray(d + 4, d + 20));
          break;
        }
      }
      kp += 2 + l;
    }
  }

  // Copy the EAPOL frame and zero the MIC field for verification.
  const eapolBytes = data.slice(eapol, Math.min(eapolEnd, eapol + 4 + 95 + keyDataLenRaw));
  if (eapolBytes.length < 4 + 95) return;
  eapolBytes.fill(0, 4 + 77, 4 + 93);

  const addr1 = macAt(data, off + 4);
  const addr2 = macAt(data, off + 10);
  const bssid = toDS ? addr1 : addr2;
  const sta = toDS ? addr2 : addr1;
  if (!bssid || !sta) return;

  const frame: HandshakeFrame = {
    message,
    keyInfo,
    keyVersion,
    replay,
    nonce: bytesToHex(nonceBytes),
    mic: bytesToHex(micBytes),
    eapol: eapolBytes,
    ack,
    micFlag,
    install,
    secure,
    packetIndex: state.packets,
    pmkid,
  };

  state.eapolFrames += 1;
  const key = `${bssid}|${sta}`;
  let bucket = state.entries.get(key);
  if (!bucket) {
    bucket = { bssid, sta, frames: [] };
    state.entries.set(key, bucket);
  }
  if (pmkid && !bucket.pmkid) bucket.pmkid = pmkid;
  if (bucket.frames.length < 160) bucket.frames.push(frame);
}

function handlePacket(data: Uint8Array, linkType: number, state: ParserState): void {
  state.packets += 1;
  walkDot11(data, linkType, state);
}

function parsePcap(u8: Uint8Array, le: boolean, state: ParserState): void {
  if (u8.length < 24) throw new Error('File pcap terlalu pendek.');
  state.linkType = readU32(u8, 20, le);
  let off = 24;
  while (off + 16 <= u8.length) {
    const inclLen = readU32(u8, off + 8, le);
    const start = off + 16;
    if (inclLen === 0) { off = start; continue; }
    if (start + inclLen > u8.length) break;
    handlePacket(u8.subarray(start, start + inclLen), state.linkType, state);
    off = start + inclLen;
  }
}

function parsePcapNg(u8: Uint8Array, state: ParserState): void {
  let off = 0;
  let le = true;
  const ifaceLinkTypes: number[] = [];
  let sawSection = false;
  while (off + 12 <= u8.length) {
    let blockType = readU32(u8, off, le);
    if (blockType === 0x0a0d0d0a) {
      // Section Header Block: detect byte order from the Byte-Order Magic.
      const bomLe = readU32(u8, off + 8, true);
      if (bomLe === 0x1a2b3c4d) le = true;
      else if (readU32(u8, off + 8, false) === 0x1a2b3c4d) le = false;
      else throw new Error('Byte-order magic pcapng tidak dikenali.');
      sawSection = true;
      blockType = 0x0a0d0d0a;
    } else if (!sawSection) {
      throw new Error('Blok pertama pcapng bukan Section Header Block.');
    }
    const blockLen = readU32(u8, off + 4, le);
    if (blockLen < 12 || off + blockLen > u8.length) break;

    if (blockType === 1) {
      // Interface Description Block
      const lt = readU16(u8, off + 8, le);
      ifaceLinkTypes.push(lt);
      if (!state.linkType) state.linkType = lt;
    } else if (blockType === 6) {
      // Enhanced Packet Block
      if (off + 28 <= u8.length) {
        const ifaceId = readU32(u8, off + 8, le);
        const capLen = readU32(u8, off + 20, le);
        const dataStart = off + 28;
        if (capLen > 0 && dataStart + capLen <= off + blockLen && dataStart + capLen <= u8.length) {
          const lt = ifaceLinkTypes[ifaceId] ?? state.linkType;
          if (!state.linkType) state.linkType = lt;
          handlePacket(u8.subarray(dataStart, dataStart + capLen), lt, state);
        }
      }
    } else if (blockType === 3) {
      // Simple Packet Block (uses interface 0)
      const origLen = readU32(u8, off + 8, le);
      const dataStart = off + 12;
      const capLen = Math.min(origLen, blockLen - 16);
      if (capLen > 0 && dataStart + capLen <= u8.length) {
        const lt = ifaceLinkTypes[0] ?? state.linkType;
        handlePacket(u8.subarray(dataStart, dataStart + capLen), lt, state);
      }
    }
    off += blockLen;
  }
}

export function parseCapture(input: Uint8Array | ArrayBuffer): CaptureAnalysis {
  const u8 = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (u8.length < 12) throw new Error('File terlalu pendek untuk capture pcap/pcapng.');
  const b0 = u8[0], b1 = u8[1], b2 = u8[2], b3 = u8[3];

  const state: ParserState = {
    linkType: 0,
    packets: 0,
    dot11Packets: 0,
    encryptedDot11Packets: 0,
    eapolFrames: 0,
    beaconFrames: 0,
    ssids: new Map(),
    entries: new Map(),
    warnings: [],
    unsupportedLink: false,
  };

  let format: CaptureAnalysis['format'];
  if (b0 === 0x0a && b1 === 0x0d && b2 === 0x0d && b3 === 0x0a) {
    format = 'pcapng';
    parsePcapNg(u8, state);
  } else if (b0 === 0xd4 && b1 === 0xc3 && b2 === 0xb2 && b3 === 0xa1) {
    format = 'pcap';
    parsePcap(u8, true, state);
  } else if (b0 === 0xa1 && b1 === 0xb2 && b2 === 0xc3 && b3 === 0xd4) {
    format = 'pcap';
    parsePcap(u8, false, state);
  } else if (b0 === 0x4d && b1 === 0x3c && b2 === 0xb2 && b3 === 0xa1) {
    format = 'pcap';
    parsePcap(u8, true, state);
  } else if (b0 === 0xa1 && b1 === 0xb2 && b2 === 0x3c && b3 === 0x4d) {
    format = 'pcap';
    parsePcap(u8, false, state);
  } else {
    throw new Error('Format tidak dikenali. Gunakan file .cap/.pcap/.pcapng (802.11 / radiotap).');
  }

  if (state.packets === 0) state.warnings.push('Tidak ada paket yang terbaca dari file capture.');
  if (state.dot11Packets === 0 && state.packets > 0) {
    state.warnings.push('Paket bukan frame 802.11 (linktype harus 105/127). Capture dari interface Ethernet tidak berisi handshake Wi-Fi.');
  }

  const ssids = [...state.ssids.values()];
  const ssidByBssid = state.ssids;
  const entries: HandshakeEntry[] = [];
  for (const bucket of state.entries.values()) {
    const frames = bucket.frames;
    const first = (m: HandshakeMessage) => frames.find((f) => f.message === m);
    const m1 = first(1);
    const m2 = first(2);
    const m3 = first(3);
    const m4 = first(4);
    const ssidInfo = ssidByBssid.get(bucket.bssid);
    const ssid = ssidInfo?.ssid || '';
    const ssidHex = ssidInfo ? bytesToHex(new TextEncoder().encode(ssidInfo.ssid)) : '';
    const pmkid = bucket.pmkid || m1?.pmkid || m2?.pmkid;
    const complete = !!(m1 && m2 && m3 && m4);
    const hasM2 = frames.some((f) => f.message === 2 && f.mic && f.nonce && !/^0+$/.test(f.nonce));
    const hasAnonce = frames.some((f) => (f.message === 1 || f.message === 3) && f.nonce && !/^0+$/.test(f.nonce));
    const keyVersion = (m2 || m3 || m1 || frames[0])?.keyVersion || 2;
    const ready = !!pmkid || (hasM2 && hasAnonce && keyVersion !== 3);
    entries.push({
      id: `${bucket.bssid}|${bucket.sta}`,
      bssid: bucket.bssid,
      sta: bucket.sta,
      ssid,
      ssidHex,
      channel: ssidInfo?.channel,
      keyVersion,
      pmkid,
      frames,
      m1,
      m2,
      m3,
      m4,
      complete,
      ready,
    });
  }
  entries.sort((a, b) => {
    if (a.ready !== b.ready) return a.ready ? -1 : 1;
    if (a.complete !== b.complete) return a.complete ? -1 : 1;
    return a.bssid.localeCompare(b.bssid) || a.sta.localeCompare(b.sta);
  });

  if (entries.length === 0 && state.dot11Packets > 0) {
    state.warnings.push('Tidak ada EAPOL-Key 4-way handshake yang ditemukan. Pastikan capture diambil saat perangkat terhubung/ases ulang.');
  }
  if (state.encryptedDot11Packets > 0 && entries.length === 0) {
    state.warnings.push(`${state.encryptedDot11Packets} frame data terenkripsi dilewati (normal untuk capture setelah sesi berjalan).`);
  }

  return {
    format,
    linkType: state.linkType,
    bytes: u8.length,
    packets: state.packets,
    dot11Packets: state.dot11Packets,
    encryptedDot11Packets: state.encryptedDot11Packets,
    eapolFrames: state.eapolFrames,
    beaconFrames: state.beaconFrames,
    ssids,
    entries,
    warnings: state.warnings,
  };
}

// ─── Crypto (WebCrypto, offline) ──────────────────────────────────────────────

function getSubtle(): SubtleCrypto {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (!c?.subtle) throw new Error('WebCrypto tidak tersedia di lingkungan ini.');
  return c.subtle;
}

async function pbkdf2Sha1(pass: Uint8Array, salt: Uint8Array, iterations: number, bits: number): Promise<Uint8Array> {
  const subtle = getSubtle();
  const key = await subtle.importKey('raw', new Uint8Array(pass), 'PBKDF2', false, ['deriveBits']);
  const out = await subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-1', salt: new Uint8Array(salt), iterations },
    key,
    bits,
  );
  return new Uint8Array(out);
}

async function hmacSha1(keyBytes: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const subtle = getSubtle();
  const key = await subtle.importKey('raw', new Uint8Array(keyBytes), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const sig = await subtle.sign('HMAC', key, new Uint8Array(data));
  return new Uint8Array(sig);
}

/** PMK = PBKDF2-HMAC-SHA1(passphrase, SSID, 4096, 256). */
export async function derivePmk(passphrase: string, ssid: string): Promise<Uint8Array> {
  const enc = new TextEncoder();
  return pbkdf2Sha1(enc.encode(passphrase), enc.encode(ssid), 4096, 256);
}

function minHex(a: string, b: string): [string, string] {
  return a.toLowerCase() <= b.toLowerCase() ? [a, b] : [b, a];
}

/** PTK = PRF-512(PMK, "Pairwise key expansion", ...); returns 64 bytes. */
export async function derivePtk(
  pmk: Uint8Array,
  apBssid: string,
  staMac: string,
  anonceHex: string,
  snonceHex: string,
): Promise<Uint8Array> {
  const [macLo, macHi] = minHex(apBssid, staMac);
  const [nonceLo, nonceHi] = minHex(anonceHex, snonceHex);
  const data = concatBytes(hexToBytes(macLo), hexToBytes(macHi), hexToBytes(nonceLo), hexToBytes(nonceHi));
  const label = new TextEncoder().encode('Pairwise key expansion');
  const out = new Uint8Array(64);
  for (let i = 0; i < 4; i++) {
    const msg = concatBytes(label, new Uint8Array([0]), data, new Uint8Array([i]));
    const block = await hmacSha1(pmk, msg);
    out.set(block.subarray(0, Math.min(20, 64 - i * 20)), i * 20);
  }
  return out;
}

export interface VerifyResult {
  matched: boolean;
  method: 'mic-m2' | 'mic-m3' | 'pmkid' | 'none';
  /** Whether this handshake/key version could be checked at all. */
  supported: boolean;
  note: string;
}

function nonZeroNonce(hex: string): boolean {
  return !!hex && !/^0+$/.test(hex);
}

export function entrySsid(entry: HandshakeEntry, override?: string): string {
  const s = (override ?? '').trim();
  return s || entry.ssid || '';
}

/**
 * Verify a single passphrase against a captured handshake entry.
 * Supports WPA/WPA2 HMAC-SHA1 MIC (key descriptor v1/v2) and PMKID lookup.
 */
export async function verifyPassphrase(
  entry: HandshakeEntry,
  ssidInput: string,
  passphrase: string,
): Promise<VerifyResult> {
  const ssid = entrySsid(entry, ssidInput);
  if (!ssid) {
    return { matched: false, method: 'none', supported: false, note: 'SSID diperlukan untuk menurunkan PMK (isi manual jika tidak ada beacon di capture).' };
  }
  if (!passphrase) {
    return { matched: false, method: 'none', supported: false, note: 'Kata sandi kosong.' };
  }
  const enc = new TextEncoder();
  const ssidForSalt = entry.ssidHex && !ssidInput.trim() ? hexToBytes(entry.ssidHex) : enc.encode(ssid);
  let pmk: Uint8Array;
  try {
    pmk = await pbkdf2Sha1(enc.encode(passphrase), ssidForSalt, 4096, 256);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return { matched: false, method: 'none', supported: false, note: `WebCrypto gagal: ${msg}` };
  }

  // 1) PMKID check (works even without a full handshake).
  if (entry.pmkid && entry.pmkid.length === 32) {
    const label = concatBytes(enc.encode('PMK Name'), hexToBytes(entry.bssid), hexToBytes(entry.sta));
    const calc = await hmacSha1(pmk, label);
    if (bytesEqual(calc.subarray(0, 16), hexToBytes(entry.pmkid))) {
      return { matched: true, method: 'pmkid', supported: true, note: 'Cocok dengan PMKID pada handshake.' };
    }
  }

  const m2Frames = entry.frames.filter((f) => f.message === 2 && f.micFlag && nonZeroNonce(f.nonce) && f.mic);
  const anonceFrames = entry.frames.filter((f) => (f.message === 1 || f.message === 3) && nonZeroNonce(f.nonce));
  const m3Frames = entry.frames.filter((f) => f.message === 3 && f.micFlag && nonZeroNonce(f.nonce) && f.mic);

  const cmacOnly = entry.keyVersion === 3 ||
    [...m2Frames, ...m3Frames].every((f) => f.keyVersion === 3);

  if (m2Frames.length > 0 && anonceFrames.length > 0 && !cmacOnly) {
    const snonces = new Map<string, string>();
    for (const m2 of m2Frames.slice(0, 8)) {
      snonces.set(m2.nonce, m2.nonce);
      for (const an of anonceFrames.slice(0, 8)) {
        if (an.keyVersion === 3) continue;
        const ptk = await derivePtk(pmk, entry.bssid, entry.sta, an.nonce, m2.nonce);
        const kck = ptk.subarray(0, 16);
        const calc = await hmacSha1(kck, m2.eapol);
        if (bytesEqual(calc.subarray(0, 16), hexToBytes(m2.mic))) {
          return { matched: true, method: 'mic-m2', supported: true, note: 'Cocok dengan MIC pada EAPOL-Key M2.' };
        }
      }
    }

    // 2) M3 MIC check using SNonce learned from M2.
    for (const m3 of m3Frames.slice(0, 8)) {
      if (m3.keyVersion === 3) continue;
      for (const snonce of snonces.keys()) {
        const ptk = await derivePtk(pmk, entry.bssid, entry.sta, m3.nonce, snonce);
        const kck = ptk.subarray(0, 16);
        const calc = await hmacSha1(kck, m3.eapol);
        if (bytesEqual(calc.subarray(0, 16), hexToBytes(m3.mic))) {
          return { matched: true, method: 'mic-m3', supported: true, note: 'Cocok dengan MIC pada EAPOL-Key M3.' };
        }
      }
    }
    return { matched: false, method: 'none', supported: true, note: 'Kata sandi tidak cocok dengan handshake.' };
  }

  if (entry.pmkid && entry.pmkid.length === 32) {
    return { matched: false, method: 'none', supported: true, note: 'Kata sandi tidak cocok dengan PMKID.' };
  }

  if (cmacOnly) {
    return {
      matched: false,
      method: 'none',
      supported: false,
      note: 'Handshake memakai AES-CMAC (WPA3/802.11w, key descriptor v3) dan tanpa PMKID; verifikasi MIC tidak didukung di WebCrypto.',
    };
  }
  return {
    matched: false,
    method: 'none',
    supported: false,
    note: 'Data handshake belum lengkap: butuh M2 (SNonce + MIC) dan M1/M3 (ANonce) atau PMKID.',
  };
}

export interface WordlistProgress {
  tested: number;
  total: number;
  current: string;
}

export interface WordlistResult {
  found: string | null;
  tested: number;
  total: number;
  aborted: boolean;
  unsupported: boolean;
  note: string;
}

/** Test a list of candidate passphrases against a captured handshake (offline). */
export async function testWordlist(
  entry: HandshakeEntry,
  ssidInput: string,
  words: string[],
  opts: {
    signal?: AbortSignal;
    onProgress?: (p: WordlistProgress) => void;
    yieldEvery?: number;
  } = {},
): Promise<WordlistResult> {
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const raw of words) {
    const w = raw.trim();
    if (!w || seen.has(w)) continue;
    seen.add(w);
    unique.push(w);
  }
  const total = unique.length;
  const yieldEvery = Math.max(1, opts.yieldEvery ?? 4);
  let tested = 0;
  for (const word of unique) {
    if (opts.signal?.aborted) {
      return { found: null, tested, total, aborted: true, unsupported: false, note: 'Dihentikan oleh pengguna.' };
    }
    let res: VerifyResult;
    try {
      res = await verifyPassphrase(entry, ssidInput, word);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      return { found: null, tested, total, aborted: false, unsupported: true, note: `Verifikasi gagal: ${msg}` };
    }
    tested += 1;
    if (!res.supported && tested === 1) {
      return { found: null, tested, total, aborted: false, unsupported: true, note: res.note };
    }
    opts.onProgress?.({ tested, total, current: word });
    if (res.matched) {
      return { found: word, tested, total, aborted: false, unsupported: false, note: res.note };
    }
    if (tested % yieldEvery === 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  }
  return { found: null, tested, total, aborted: false, unsupported: false, note: 'Kata sandi tidak ditemukan dalam daftar.' };
}

/** Small built-in list of commonly abused Wi-Fi passphrases for quick self-audits. */
export const COMMON_WIFI_PASSWORDS: string[] = [
  '12345678', '123456789', '1234567890', '12345678910', '11111111', '00000000', '88888888',
  'password', 'password1', 'password123', 'passw0rd', 'P@ssw0rd', 'Password123', 'admin123',
  'admin1234', 'administrator', 'root1234', 'qwerty123', 'qwertyui', 'qwertyuiop', 'asdfghjk',
  'zxcvbnm1', '1q2w3e4r', '1qaz2wsx', 'q1w2e3r4', 'iloveyou', 'letmein1', 'welcome1',
  'welcome123', 'secret123', 'rahasia123', 'indonesia', 'indonesia123', 'bismillah', 'bismillah1',
  'jakarta123', 'bandung123', 'surabaya1', 'jogja123', 'rumah123', 'wifi1234', 'wifi12345',
  'internet', 'internet123', 'telkom123', 'indihome', 'indihome123', 'mywifi123', 'homewifi',
  'guest1234', 'default123', 'changeme', 'wifi', 'wifi2024', 'wifi2025', 'wifi2026',
  'namakamu', 'sayang123', 'cinta123', 'aku12345', 'bebas123', 'kucing123', 'nokiapw',
  'samsung123', 'xiaomi123', 'oppo1234', 'vivo1234', 'realme123', '123123123', '11223344',
];

export function parseWordlistText(text: string, limit = 20000): string[] {
  const out: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const w = line.trim();
    if (!w || w.startsWith('#')) continue;
    out.push(w);
    if (out.length >= limit) break;
  }
  return out;
}
