export interface SendPairingDescription {
  type: 'offer' | 'answer';
  sdp: string;
}

const RAW_PREFIX = 'mandala-send:v1:';
const COMPRESSED_PREFIX = 'mandala-send:v1z:';
const MAX_PAIRING_CODE_LENGTH = 200_000;
const MAX_SDP_LENGTH = 100_000;
const MAX_PAIRING_PAYLOAD_BYTES = 150_000;

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(value: string): Uint8Array {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function transformBytes(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const source = new Blob([bytes.slice().buffer as ArrayBuffer]).stream();
  const reader = source.pipeThrough(stream).getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_PAIRING_PAYLOAD_BYTES) {
        await reader.cancel();
        throw new Error('Payload pairing melewati batas ukuran.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const result = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}

export async function encodeSendPairing(description: SendPairingDescription): Promise<string> {
  if ((description.type !== 'offer' && description.type !== 'answer') || typeof description.sdp !== 'string' || description.sdp.length > MAX_SDP_LENGTH) {
    throw new Error('Deskripsi pairing tidak valid atau terlalu besar.');
  }
  const payload = new TextEncoder().encode(JSON.stringify({ version: 1, ...description }));
  if (typeof CompressionStream !== 'undefined') {
    try {
      const compressed = await transformBytes(payload, new CompressionStream('deflate'));
      if (compressed.length < payload.length) return COMPRESSED_PREFIX + toBase64Url(compressed);
    } catch {
      // Older WebViews can use the uncompressed pairing format.
    }
  }
  return RAW_PREFIX + toBase64Url(payload);
}

export async function decodeSendPairing(input: string): Promise<SendPairingDescription> {
  let code = input.trim();
  try {
    const url = new URL(code);
    code = url.searchParams.get('mandalaSend') || code;
  } catch {
    // The scanner may provide the raw pairing code rather than a URL.
  }
  if (!code || code.length > MAX_PAIRING_CODE_LENGTH) throw new Error('Kode pairing kosong atau terlalu besar.');

  const compressed = code.startsWith(COMPRESSED_PREFIX);
  const prefix = compressed ? COMPRESSED_PREFIX : RAW_PREFIX;
  if (!code.startsWith(prefix)) throw new Error('QR bukan kode Mandala Send yang dikenali.');
  let bytes = fromBase64Url(code.slice(prefix.length));
  if (compressed) {
    if (typeof DecompressionStream === 'undefined') throw new Error('WebView ini tidak mendukung dekompresi kode pairing.');
    bytes = await transformBytes(bytes, new DecompressionStream('deflate'));
  }

  const payload = JSON.parse(new TextDecoder().decode(bytes)) as Partial<SendPairingDescription> & { version?: number };
  if (payload.version !== 1 || (payload.type !== 'offer' && payload.type !== 'answer') || typeof payload.sdp !== 'string' || payload.sdp.length > MAX_SDP_LENGTH) {
    throw new Error('Isi kode pairing tidak valid.');
  }
  return { type: payload.type, sdp: payload.sdp };
}

export function waitForIceGathering(peer: RTCPeerConnection, timeoutMs = 12_000): Promise<boolean> {
  if (peer.iceGatheringState === 'complete') return Promise.resolve(true);
  return new Promise((resolve) => {
    let timer: number;
    const finish = (complete: boolean) => {
      window.clearTimeout(timer);
      peer.removeEventListener('icegatheringstatechange', onStateChange);
      resolve(complete);
    };
    const onStateChange = () => {
      if (peer.iceGatheringState === 'complete') finish(true);
    };
    peer.addEventListener('icegatheringstatechange', onStateChange);
    timer = window.setTimeout(() => finish(peer.iceGatheringState === 'complete'), timeoutMs);
  });
}