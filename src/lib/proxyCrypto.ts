/**
 * Browser/WebView WebCrypto helpers for ProxyPin AES payload inspection.
 * Supports AES-GCM, AES-CBC and AES-CTR with hex/base64/utf8 inputs.
 */

export type AesMode = 'AES-GCM' | 'AES-CBC' | 'AES-CTR';
export type AesEncoding = 'utf8' | 'base64' | 'hex';

export interface AesParams {
  input: string;
  key: string;
  iv: string;
  mode: AesMode;
  inputEncoding: AesEncoding;
  keyEncoding: AesEncoding;
  ivEncoding: AesEncoding;
  outputEncoding: AesEncoding;
  aad?: string;
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function hexToBytes(raw: string): Uint8Array {
  const clean = raw.replace(/[\s:-]/g, '');
  if (!clean || clean.length % 2 !== 0 || /[^0-9a-fA-F]/.test(clean)) {
    throw new Error('Input hex tidak valid.');
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function base64ToBytes(raw: string): Uint8Array {
  const clean = raw.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  if (!clean) return new Uint8Array();
  const padded = clean + '='.repeat((4 - (clean.length % 4)) % 4);
  let bin: string;
  try {
    bin = atob(padded);
  } catch {
    throw new Error('Input Base64 tidak valid.');
  }
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function decodeBytes(text: string, enc: AesEncoding): Uint8Array {
  if (enc === 'hex') return hexToBytes(text);
  if (enc === 'base64') return base64ToBytes(text);
  return new TextEncoder().encode(text);
}

function encodeBytes(bytes: Uint8Array, enc: AesEncoding): string {
  if (enc === 'hex') return bytesToHex(bytes);
  if (enc === 'base64') return bytesToBase64(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error('Hasil dekripsi bukan teks UTF-8 valid. Pilih output Base64 atau Hex.');
  }
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function subtle(): SubtleCrypto {
  const c = typeof globalThis !== 'undefined' ? (globalThis.crypto as Crypto | undefined) : undefined;
  if (!c?.subtle) throw new Error('WebCrypto (crypto.subtle) tidak tersedia di WebView ini.');
  return c.subtle;
}

/** Run AES encrypt/decrypt using WebCrypto; returns text encoded per outputEncoding. */
export async function runAes(op: 'encrypt' | 'decrypt', params: AesParams): Promise<string> {
  const api = subtle();
  const keyBytes = decodeBytes(params.key, params.keyEncoding);
  if (![16, 24, 32].includes(keyBytes.length)) {
    throw new Error(`Panjang key AES harus 16/24/32 byte (sekarang ${keyBytes.length} byte).`);
  }
  const ivBytes = decodeBytes(params.iv, params.ivEncoding);
  if (params.mode === 'AES-CBC' && ivBytes.length !== 16) {
    throw new Error(`IV AES-CBC harus 16 byte (sekarang ${ivBytes.length} byte).`);
  }
  if (params.mode === 'AES-CTR' && ivBytes.length !== 16) {
    throw new Error(`Counter AES-CTR harus 16 byte (sekarang ${ivBytes.length} byte).`);
  }
  if (ivBytes.length === 0) throw new Error('IV/counter wajib diisi.');

  const data = toArrayBuffer(decodeBytes(params.input, params.inputEncoding));
  const ivBuf = toArrayBuffer(ivBytes);
  const algorithm: AesAlgorithm = params.mode === 'AES-GCM'
    ? { name: 'AES-GCM', iv: ivBuf, tagLength: 128, ...(params.aad ? { additionalData: toArrayBuffer(new TextEncoder().encode(params.aad)) } : {}) }
    : params.mode === 'AES-CBC'
      ? { name: 'AES-CBC', iv: ivBuf }
      : { name: 'AES-CTR', counter: ivBuf, length: 128 };

  const key = await api.importKey('raw', toArrayBuffer(keyBytes), { name: params.mode }, false, [op === 'encrypt' ? 'encrypt' : 'decrypt']);
  const result = op === 'encrypt'
    ? await api.encrypt(algorithm, key, data)
    : await api.decrypt(algorithm, key, data);
  return encodeBytes(new Uint8Array(result), params.outputEncoding);
}

type AesAlgorithm =
  | { name: 'AES-GCM'; iv: ArrayBuffer; tagLength: number; additionalData?: ArrayBuffer }
  | { name: 'AES-CBC'; iv: ArrayBuffer }
  | { name: 'AES-CTR'; counter: ArrayBuffer; length: number };
