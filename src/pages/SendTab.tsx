import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  CheckCircle2,
  Clipboard,
  Download,
  FileUp,
  LoaderCircle,
  QrCode,
  ScanLine,
  Send,
  ShieldCheck,
  Square,
  Wifi,
  X,
} from 'lucide-react';
import { Chip, PageHeader, ProgressBar, SectionCard } from '../components/ui';
import { decodeSendPairing, encodeSendPairing, waitForIceGathering } from '../lib/sendPairing';
import { showAlert, showConfirm } from '../lib/uiDialog';
import { showToast } from '../lib/toast';

const MAX_FILE_SIZE = 64 * 1024 * 1024;
const MAX_TEXT_SIZE = 32 * 1024;
const CHUNK_SIZE = 48 * 1024;
const BUFFER_LIMIT = 512 * 1024;

type PairState = 'idle' | 'preparing' | 'waiting' | 'answering' | 'connecting' | 'connected' | 'failed';
type TransferState = { name: string; sent: number; total: number; direction: 'send' | 'receive'; complete: boolean };

interface IncomingFile {
  id: string;
  channel: RTCDataChannel;
  name: string;
  type: string;
  size: number;
  received: number;
  chunks: ArrayBuffer[];
}

interface PendingFileAck {
  id: string;
  channel: RTCDataChannel;
  resolve: () => void;
  reject: (error: Error) => void;
  readyResolve: () => void;
  readyReject: (error: Error) => void;
  readyTimeout: number;
  timeout: number | null;
}

interface PendingTextAck {
  id: string;
  channel: RTCDataChannel;
  resolve: () => void;
  reject: (error: Error) => void;
  timeout: number;
}

interface BarcodeDetection {
  rawValue: string;
}

interface BarcodeScanner {
  detect(source: HTMLVideoElement): Promise<BarcodeDetection[]>;
}

type BarcodeScannerConstructor = new (options: { formats: string[] }) => BarcodeScanner;

function qrValue(code: string): string {
  if (window.location.protocol !== 'https:') return code;
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('mandalaSend', code);
  return url.toString();
}

async function createQrImage(value: string): Promise<string> {
  const qr = await import('qrcode');
  return qr.toDataURL(value, { errorCorrectionLevel: 'L', margin: 2, width: 300, color: { dark: '#10231a', light: '#ffffff' } });
}

function safeFileName(name: string): string {
  return name.replace(/[\\/\u0000-\u001f]/g, '_').slice(0, 180) || 'mandala-file';
}

function isRtcSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.RTCPeerConnection === 'function';
}

export default function SendTab() {
  const [pairState, setPairState] = useState<PairState>('idle');
  const [pairingImage, setPairingImage] = useState('');
  const [pairingValue, setPairingValue] = useState('');
  const [pairingCode, setPairingCode] = useState('');
  const [manualCode, setManualCode] = useState('');
  const [scanOpen, setScanOpen] = useState(false);
  const [scanError, setScanError] = useState('');
  const [error, setError] = useState('');
  const [peerMessage, setPeerMessage] = useState('Belum ada perangkat yang terhubung.');
  const [files, setFiles] = useState<File[]>([]);
  const [textDraft, setTextDraft] = useState('');
  const [receivedText, setReceivedText] = useState('');
  const [transfer, setTransfer] = useState<TransferState | null>(null);
  const [transferBusy, setTransferBusy] = useState(false);
  const [incomingLabel, setIncomingLabel] = useState('');
  const [copied, setCopied] = useState(false);
  const peerRef = useRef<RTCPeerConnection | null>(null);
  const channelRef = useRef<RTCDataChannel | null>(null);
  const incomingRef = useRef<IncomingFile | null>(null);
  const transferBusyRef = useRef(false);
  const sendTaskRef = useRef<symbol | null>(null);
  const pendingFileAckRef = useRef<PendingFileAck | null>(null);
  const pendingTextAckRef = useRef<PendingTextAck | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const deepLinkCodeRef = useRef(new URLSearchParams(window.location.search).get('mandalaSend'));
  const deepLinkHandledRef = useRef(false);
  const handleCodeRef = useRef<(value: string) => void>(() => {});

  const connected = pairState === 'connected' && channelRef.current?.readyState === 'open';

  function resetPairing() {
    const pendingText = pendingTextAckRef.current;
    if (pendingText) {
      window.clearTimeout(pendingText.timeout);
      pendingTextAckRef.current = null;
      pendingText.reject(new Error('Pengiriman teks dibatalkan saat pairing direset.'));
    }
    const pending = pendingFileAckRef.current;
    if (pending) {
      window.clearTimeout(pending.readyTimeout);
      if (pending.timeout !== null) window.clearTimeout(pending.timeout);
      pendingFileAckRef.current = null;
      const reason = new Error('Transfer dibatalkan saat pairing direset.');
      pending.readyReject(reason);
      pending.reject(reason);
    }
    sendTaskRef.current = null;
    transferBusyRef.current = false;
    setTransferBusy(false);
    const channel = channelRef.current;
    if (channel) {
      channel.onopen = null;
      channel.onclose = null;
      channel.onerror = null;
      channel.onmessage = null;
      try { channel.close(); } catch { /* already closed */ }
    }
    channelRef.current = null;
    const peer = peerRef.current;
    peerRef.current = null;
    if (peer) {
      peer.onconnectionstatechange = null;
      peer.ondatachannel = null;
      try { peer.close(); } catch { /* already closed */ }
    }
    incomingRef.current = null;
    setPairState('idle');
    setPairingImage('');
    setPairingValue('');
    setPairingCode('');
    setTransfer(null);
    setIncomingLabel('');
    setPeerMessage('Pairing dihentikan.');
    setError('');
  }

  async function finishIncomingFile(channel: RTCDataChannel) {
    const incoming = incomingRef.current;
    if (!incoming || incoming.channel !== channel) throw new Error('Data akhir diterima tanpa metadata file.');
    if (incoming.received !== incoming.size) throw new Error('Ukuran file tidak cocok; transfer dibatalkan.');
    const blob = new Blob(incoming.chunks, { type: incoming.type || 'application/octet-stream' });
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = safeFileName(incoming.name);
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 30_000);
    setIncomingLabel(incoming.name);
    setTransfer({ name: incoming.name, sent: incoming.size, total: incoming.size, direction: 'receive', complete: true });
    incomingRef.current = null;
    transferBusyRef.current = false;
    setTransferBusy(false);
    try { channel.send(JSON.stringify({ type: 'file-ack', id: incoming.id })); } catch { /* peer may disconnect after receiving */ }
    showToast(`File diterima: ${safeFileName(incoming.name)}`, 'success');
  }

  async function handleChannelMessage(data: unknown, channel: RTCDataChannel) {
    if (typeof data === 'string') {
      if (data.length > MAX_TEXT_SIZE + 4096) throw new Error('Metadata transfer terlalu besar.');
      const message = JSON.parse(data) as { type?: string; id?: string; name?: string; size?: number; mime?: string; message?: string; text?: string };
      if (message.type === 'text') {
        if (typeof message.id !== 'string' || message.id.length > 100 || typeof message.text !== 'string' || new TextEncoder().encode(message.text).byteLength > MAX_TEXT_SIZE) {
          channel.send(JSON.stringify({ type: 'text-error', id: message.id, message: 'Teks tidak valid atau melebihi 32 KiB.' }));
          return;
        }
        if (transferBusyRef.current) {
          channel.send(JSON.stringify({ type: 'text-error', id: message.id, message: 'Perangkat ini sedang memproses transfer lain.' }));
          return;
        }
        transferBusyRef.current = true;
        setTransferBusy(true);
        const accepted = await showConfirm(
          `Terima teks (${new TextEncoder().encode(message.text).byteLength} byte) dari perangkat yang dipasangkan?`,
          { title: 'Teks Masuk', confirmText: 'Terima', cancelText: 'Tolak' },
        );
        if (channelRef.current !== channel || channel.readyState !== 'open') return;
        if (!accepted) {
          channel.send(JSON.stringify({ type: 'text-error', id: message.id, message: 'Penerima menolak teks.' }));
          transferBusyRef.current = false;
          setTransferBusy(false);
          return;
        }
        channel.send(JSON.stringify({ type: 'text-ack', id: message.id }));
        setReceivedText(message.text);
        transferBusyRef.current = false;
        setTransferBusy(false);
        showToast('Teks diterima.', 'success');
        return;
      }
      if (message.type === 'text-ack' || message.type === 'text-error') {
        const pending = pendingTextAckRef.current;
        if (!pending || pending.channel !== channel || message.id !== pending.id) return;
        pendingTextAckRef.current = null;
        window.clearTimeout(pending.timeout);
        if (message.type === 'text-ack') pending.resolve();
        else pending.reject(new Error(message.message || 'Penerima menolak teks.'));
        return;
      }
      if (message.type === 'file-start') {
        if (typeof message.id !== 'string' || message.id.length > 100 || typeof message.name !== 'string' || !Number.isSafeInteger(message.size) || (message.size || 0) < 0 || (message.size || 0) > MAX_FILE_SIZE) {
          throw new Error('Metadata file tidak valid atau ukuran melewati batas 64 MiB.');
        }
        if (transferBusyRef.current) {
          channel.send(JSON.stringify({ type: 'file-error', id: message.id, message: 'Perangkat ini sedang memproses transfer lain.' }));
          return;
        }
        transferBusyRef.current = true;
        setTransferBusy(true);
        const safeName = safeFileName(message.name);
        const size = message.size || 0;
        const accepted = await showConfirm(
          `Terima “${safeName}” (${(size / (1024 * 1024)).toFixed(2)} MiB) dari perangkat yang dipasangkan?`,
          { title: 'File Masuk', confirmText: 'Terima', cancelText: 'Tolak' },
        );
        if (channelRef.current !== channel || channel.readyState !== 'open') return;
        if (!accepted) {
          channel.send(JSON.stringify({ type: 'file-error', id: message.id, message: 'Penerima menolak file.' }));
          transferBusyRef.current = false;
          setTransferBusy(false);
          return;
        }
        incomingRef.current = { id: message.id, channel, name: safeName, type: String(message.mime || ''), size, received: 0, chunks: [] };
        setTransfer({ name: safeName, sent: 0, total: size, direction: 'receive', complete: false });
        setIncomingLabel('Menerima file...');
        channel.send(JSON.stringify({ type: 'file-ready', id: message.id }));
        return;
      }
      if (message.type === 'file-end') {
        if (!incomingRef.current || incomingRef.current.channel !== channel || message.id !== incomingRef.current.id) throw new Error('Penanda akhir tidak cocok dengan file yang sedang diterima.');
        await finishIncomingFile(channel);
        return;
      }
      if (message.type === 'file-ready' || message.type === 'file-ack' || message.type === 'file-error') {
        const pending = pendingFileAckRef.current;
        if (!pending || pending.channel !== channel || message.id !== pending.id) return;
        if (message.type === 'file-ready') {
          window.clearTimeout(pending.readyTimeout);
          pending.readyResolve();
          return;
        }
        window.clearTimeout(pending.readyTimeout);
        if (pending.timeout !== null) window.clearTimeout(pending.timeout);
        pendingFileAckRef.current = null;
        if (message.type === 'file-ack') pending.resolve();
        else {
          const reason = new Error(message.message || 'Penerima menolak transfer file.');
          pending.readyReject(reason);
          pending.reject(reason);
        }
        return;
      }
      throw new Error('Pesan transfer tidak dikenal.');
    }

    const incoming = incomingRef.current;
    if (!incoming || incoming.channel !== channel) throw new Error('Chunk file diterima tanpa metadata awal.');
    const chunk = data instanceof ArrayBuffer ? data : data instanceof Blob ? await data.arrayBuffer() : null;
    if (!chunk || incoming.received + chunk.byteLength > incoming.size) throw new Error('Ukuran chunk melewati ukuran file yang diumumkan.');
    incoming.chunks.push(chunk);
    incoming.received += chunk.byteLength;
    if (incoming.received === incoming.size || incoming.received % (CHUNK_SIZE * 8) === 0) {
      setTransfer({ name: incoming.name, sent: incoming.received, total: incoming.size, direction: 'receive', complete: false });
    }
  }

  function configureChannel(channel: RTCDataChannel) {
    channelRef.current = channel;
    channel.binaryType = 'arraybuffer';
    channel.bufferedAmountLowThreshold = BUFFER_LIMIT / 2;
    channel.onopen = () => {
      setPairState('connected');
      setPairingImage('');
      setPairingValue('');
      setPairingCode('');
      setPeerMessage('Koneksi peer-to-peer siap. Kedua perangkat dapat mengirim file.');
      showToast('Mandala Send terhubung.', 'success');
    };
    channel.onclose = () => {
      const pendingText = pendingTextAckRef.current;
      if (pendingText?.channel === channel) {
        window.clearTimeout(pendingText.timeout);
        pendingTextAckRef.current = null;
        pendingText.reject(new Error('Koneksi terputus sebelum teks dikonfirmasi.'));
      }
      const pending = pendingFileAckRef.current;
      if (pending?.channel === channel) {
        window.clearTimeout(pending.readyTimeout);
        if (pending.timeout !== null) window.clearTimeout(pending.timeout);
        pendingFileAckRef.current = null;
        const reason = new Error('Koneksi terputus sebelum transfer dikonfirmasi.');
        pending.readyReject(reason);
        pending.reject(reason);
      }
      if (incomingRef.current?.channel === channel) {
        incomingRef.current = null;
        transferBusyRef.current = false;
        setTransferBusy(false);
      }
      setPairState('idle');
      setPeerMessage('Koneksi ditutup. Buat pairing baru untuk menyambung lagi.');
    };
    channel.onerror = () => setError('Kanal transfer mengalami gangguan. Periksa jaringan kedua perangkat.');
    channel.onmessage = (event) => {
      void handleChannelMessage(event.data, channel).catch((cause) => {
        const incoming = incomingRef.current;
        if (incoming?.channel === channel && channel.readyState === 'open') {
          try { channel.send(JSON.stringify({ type: 'file-error', id: incoming.id, message: 'File gagal diterima atau divalidasi.' })); } catch { /* channel already closing */ }
        }
        if (incoming?.channel === channel) {
          incomingRef.current = null;
          transferBusyRef.current = false;
          setTransferBusy(false);
        }
        setError(cause instanceof Error ? cause.message : 'Gagal menerima file.');
      });
    };
  }

  function watchPeer(peer: RTCPeerConnection) {
    peer.onconnectionstatechange = () => {
      if (peer.connectionState === 'connected') {
        setPairState('connected');
        setPeerMessage('Koneksi peer-to-peer siap. Kedua perangkat dapat mengirim file.');
      } else if (peer.connectionState === 'failed') {
        setPairState('failed');
        setPeerMessage('Perangkat tidak dapat terhubung langsung. Pastikan keduanya berada di jaringan yang sama.');
      } else if (peer.connectionState === 'disconnected') {
        setPeerMessage('Koneksi terputus. Menunggu jaringan pulih...');
      }
    };
  }

  async function setPairingDisplay(code: string, kind: 'offer' | 'answer') {
    const value = qrValue(code);
    const image = await createQrImage(value);
    setPairingCode(code);
    setPairingValue(value);
    setPairingImage(image);
    setPairState(kind === 'offer' ? 'waiting' : 'answering');
  }

  async function createPairing() {
    if (!isRtcSupported()) {
      setError('Browser ini tidak mendukung WebRTC. Gunakan Chrome/Edge atau WebView Android terbaru.');
      return;
    }
    resetPairing();
    setError('');
    setPairState('preparing');
    setPeerMessage('Membuat penawaran koneksi langsung...');
    try {
      const peer = new RTCPeerConnection({ iceServers: [] });
      peerRef.current = peer;
      watchPeer(peer);
      configureChannel(peer.createDataChannel('mandala-send', { ordered: true }));
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      const gathered = await waitForIceGathering(peer);
      if (!peer.localDescription?.sdp) throw new Error('Browser tidak menghasilkan deskripsi koneksi.');
      const code = await encodeSendPairing({ type: 'offer', sdp: peer.localDescription.sdp });
      await setPairingDisplay(code, 'offer');
      setPeerMessage(gathered
        ? 'Pindai QR ini dari perangkat penerima. Setelah itu pindai QR jawaban yang muncul di perangkat tersebut.'
        : 'Kandidat jaringan masih parsial. QR dibuat, tetapi kedua perangkat sebaiknya berada di Wi-Fi yang sama.');
    } catch (cause) {
      resetPairing();
      setPairState('failed');
      setError(cause instanceof Error ? cause.message : 'Gagal membuat pairing.');
    }
  }

  async function handlePairingCode(rawValue: string) {
    setError('');
    try {
      const pairing = await decodeSendPairing(rawValue);
      if (pairing.type === 'offer') {
        resetPairing();
        setPairState('preparing');
        setPeerMessage('Offer diterima. Menyiapkan jawaban pairing...');
        const peer = new RTCPeerConnection({ iceServers: [] });
        peerRef.current = peer;
        watchPeer(peer);
        peer.ondatachannel = (event) => configureChannel(event.channel);
        await peer.setRemoteDescription({ type: 'offer', sdp: pairing.sdp });
        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);
        const gathered = await waitForIceGathering(peer);
        if (!peer.localDescription?.sdp) throw new Error('Browser tidak menghasilkan jawaban koneksi.');
        const code = await encodeSendPairing({ type: 'answer', sdp: peer.localDescription.sdp });
        await setPairingDisplay(code, 'answer');
        setPeerMessage(gathered
          ? 'Tunjukkan QR jawaban ini kepada perangkat yang membuat pairing.'
          : 'Kandidat jaringan masih parsial. Dekatkan perangkat dan pastikan satu Wi-Fi.');
        return;
      }

      const peer = peerRef.current;
      if (!peer || !channelRef.current) throw new Error('Mulai pairing di perangkat ini dahulu, lalu pindai QR jawaban.');
      await peer.setRemoteDescription({ type: 'answer', sdp: pairing.sdp });
      setPairingImage('');
      setPairingValue('');
      setPairingCode('');
      setPairState('connecting');
      setPeerMessage('Jawaban diterapkan. Menghubungkan perangkat...');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Kode pairing tidak dapat diproses.');
      setPairState((state) => state === 'connected' ? state : 'failed');
    }
  }

  handleCodeRef.current = (value) => { void handlePairingCode(value); };

  useEffect(() => {
    const code = deepLinkCodeRef.current;
    if (!code || deepLinkHandledRef.current) return;
    deepLinkHandledRef.current = true;
    const url = new URL(window.location.href);
    url.searchParams.delete('mandalaSend');
    window.history.replaceState({}, '', url.toString());
    void handleCodeRef.current(code);
  }, []);

  useEffect(() => {
    if (!scanOpen) return;
    let disposed = false;
    let stream: MediaStream | null = null;
    let scanTimer = 0;
    let detecting = false;
    const BarcodeDetector = (window as unknown as { BarcodeDetector?: BarcodeScannerConstructor }).BarcodeDetector;
    if (!BarcodeDetector || !navigator.mediaDevices?.getUserMedia) {
      setScanError('Pemindaian QR kamera tidak tersedia di browser ini. Tempel kode pairing di bawah sebagai gantinya.');
      return () => { disposed = true; };
    }

    const detector = new BarcodeDetector({ formats: ['qr_code'] });
    setScanError('Arahkan kamera ke QR Mandala Send.');
    void navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      .then(async (cameraStream) => {
        if (disposed) { cameraStream.getTracks().forEach((track) => track.stop()); return; }
        stream = cameraStream;
        const video = videoRef.current;
        if (!video) throw new Error('Pratinjau kamera belum siap.');
        video.srcObject = cameraStream;
        await video.play();
        scanTimer = window.setInterval(async () => {
          if (detecting || video.readyState < 2) return;
          detecting = true;
          try {
            const results = await detector.detect(video);
            if (results[0]?.rawValue && !disposed) {
              setScanOpen(false);
              handleCodeRef.current(results[0].rawValue);
            }
          } catch {
            setScanError('QR tidak terbaca. Atur cahaya/jarak kamera atau tempel kode secara manual.');
          } finally {
            detecting = false;
          }
        }, 300);
      })
      .catch((cause) => {
        if (!disposed) setScanError(cause instanceof Error ? cause.message : 'Izin kamera ditolak. Tempel kode pairing secara manual.');
      });

    return () => {
      disposed = true;
      window.clearInterval(scanTimer);
      stream?.getTracks().forEach((track) => track.stop());
      if (videoRef.current) videoRef.current.srcObject = null;
    };
  }, [scanOpen]);

  useEffect(() => () => {
    sendTaskRef.current = null;
    transferBusyRef.current = false;
    const pendingText = pendingTextAckRef.current;
    if (pendingText) {
      window.clearTimeout(pendingText.timeout);
      pendingTextAckRef.current = null;
      pendingText.reject(new Error('Halaman Send ditutup sebelum teks terkirim.'));
    }
    const pending = pendingFileAckRef.current;
    if (pending) {
      window.clearTimeout(pending.readyTimeout);
      if (pending.timeout !== null) window.clearTimeout(pending.timeout);
      pendingFileAckRef.current = null;
      const reason = new Error('Halaman Send ditutup sebelum transfer selesai.');
      pending.readyReject(reason);
      pending.reject(reason);
    }
    try { channelRef.current?.close(); } catch { /* already closed */ }
    try { peerRef.current?.close(); } catch { /* already closed */ }
  }, []);

  function pickFiles(event: ChangeEvent<HTMLInputElement>) {
    const chosen = Array.from(event.target.files || []);
    event.target.value = '';
    const oversized = chosen.find((file) => file.size > MAX_FILE_SIZE);
    if (oversized) {
      void showAlert(`“${oversized.name}” melebihi batas 64 MiB per file.`, { title: 'File Terlalu Besar' });
      return;
    }
    setFiles(chosen);
    setTransfer(null);
  }

  function waitForBuffer(channel: RTCDataChannel): Promise<void> {
    if (channel.readyState !== 'open') return Promise.reject(new Error('Koneksi terputus saat mengirim.'));
    if (channel.bufferedAmount <= BUFFER_LIMIT) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const cleanup = () => {
        channel.removeEventListener('bufferedamountlow', onLow);
        channel.removeEventListener('close', onClose);
      };
      const onLow = () => { cleanup(); resolve(); };
      const onClose = () => { cleanup(); reject(new Error('Koneksi terputus saat mengirim.')); };
      channel.addEventListener('bufferedamountlow', onLow, { once: true });
      channel.addEventListener('close', onClose, { once: true });
      if (channel.readyState !== 'open') onClose();
      else if (channel.bufferedAmount <= BUFFER_LIMIT) onLow();
    });
  }

  async function sendFiles() {
    const channel = channelRef.current;
    if (!channel || channel.readyState !== 'open') {
      setError('Koneksi belum siap. Pairing kedua perangkat terlebih dahulu.');
      return;
    }
    if (!files.length || transferBusyRef.current) return;
    setError('');
    const sendTask = Symbol('send-task');
    sendTaskRef.current = sendTask;
    transferBusyRef.current = true;
    setTransferBusy(true);
    let activeFileId: string | null = null;
    try {
      for (const file of files) {
        const id = `file-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        activeFileId = id;
        let resolveAck!: () => void;
        let rejectAck!: (cause: Error) => void;
        const ackPromise = new Promise<void>((resolve, reject) => { resolveAck = resolve; rejectAck = reject; });
        void ackPromise.catch(() => {});
        let resolveReady!: () => void;
        let rejectReady!: (cause: Error) => void;
        const readyPromise = new Promise<void>((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });
        void readyPromise.catch(() => {});
        const pending: PendingFileAck = {
          id,
          channel,
          resolve: resolveAck,
          reject: rejectAck,
          readyResolve: resolveReady,
          readyReject: rejectReady,
          readyTimeout: 0,
          timeout: null,
        };
        pending.readyTimeout = window.setTimeout(() => {
          if (pendingFileAckRef.current !== pending) return;
          pendingFileAckRef.current = null;
          const reason = new Error('Penerima belum menyetujui file. Periksa perangkat lalu coba lagi.');
          pending.readyReject(reason);
          pending.reject(reason);
        }, 120_000);
        pendingFileAckRef.current = pending;
        channel.send(JSON.stringify({ type: 'file-start', id, name: safeFileName(file.name), size: file.size, mime: file.type }));
        await readyPromise;
        window.clearTimeout(pending.readyTimeout);
        let sent = 0;
        setTransfer({ name: file.name, sent, total: file.size, direction: 'send', complete: false });
        while (sent < file.size) {
          if (channel.readyState !== 'open') throw new Error('Koneksi terputus saat mengirim.');
          await waitForBuffer(channel);
          const end = Math.min(file.size, sent + CHUNK_SIZE);
          const chunk = await file.slice(sent, end).arrayBuffer();
          channel.send(chunk);
          sent = end;
          if (sent === file.size || sent % (CHUNK_SIZE * 8) === 0) {
            setTransfer({ name: file.name, sent, total: file.size, direction: 'send', complete: false });
          }
        }
        channel.send(JSON.stringify({ type: 'file-end', id }));
        pending.timeout = window.setTimeout(() => {
          if (pendingFileAckRef.current !== pending) return;
          pendingFileAckRef.current = null;
          pending.reject(new Error('Penerima belum mengonfirmasi file. Periksa koneksi lalu coba lagi.'));
        }, Math.min(600_000, Math.max(30_000, 30_000 + (file.size / (512 * 1024)) * 1000)));
        await ackPromise;
        if (pendingFileAckRef.current === pending) {
          if (pending.timeout !== null) window.clearTimeout(pending.timeout);
          pendingFileAckRef.current = null;
        }
        activeFileId = null;
        setTransfer({ name: file.name, sent: file.size, total: file.size, direction: 'send', complete: true });
      }
      setFiles([]);
      showToast('Semua file berhasil dikirim.', 'success');
    } catch (cause) {
      const pending = pendingFileAckRef.current;
      if (pending && pending.id === activeFileId) {
        window.clearTimeout(pending.readyTimeout);
        if (pending.timeout !== null) window.clearTimeout(pending.timeout);
        pendingFileAckRef.current = null;
        const reason = new Error('Pengiriman dibatalkan atau gagal.');
        pending.readyReject(reason);
        pending.reject(reason);
      }
      if (sendTaskRef.current === sendTask) {
        setError(cause instanceof Error ? cause.message : 'Pengiriman gagal.');
      }
    } finally {
      if (sendTaskRef.current === sendTask) {
        sendTaskRef.current = null;
        transferBusyRef.current = false;
        setTransferBusy(false);
      }
    }
  }

  async function sendText() {
    const channel = channelRef.current;
    if (!channel || channel.readyState !== 'open') {
      setError('Koneksi belum siap. Pairing kedua perangkat terlebih dahulu.');
      return;
    }
    if (!textDraft.trim() || transferBusyRef.current) return;
    const byteLength = new TextEncoder().encode(textDraft).byteLength;
    if (byteLength > MAX_TEXT_SIZE) {
      setError('Teks melebihi batas 32 KiB.');
      return;
    }
    const id = `text-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    let resolveAck!: () => void;
    let rejectAck!: (cause: Error) => void;
    const ack = new Promise<void>((resolve, reject) => { resolveAck = resolve; rejectAck = reject; });
    void ack.catch(() => {});
    const task = Symbol('send-text');
    sendTaskRef.current = task;
    transferBusyRef.current = true;
    setTransferBusy(true);
    pendingTextAckRef.current = {
      id,
      channel,
      resolve: resolveAck,
      reject: rejectAck,
      timeout: window.setTimeout(() => {
        if (pendingTextAckRef.current?.id !== id) return;
        pendingTextAckRef.current = null;
        rejectAck(new Error('Teks belum dikonfirmasi penerima. Periksa koneksi lalu coba lagi.'));
      }, 120_000),
    };
    try {
      channel.send(JSON.stringify({ type: 'text', id, text: textDraft }));
      await ack;
      if (sendTaskRef.current === task) {
        setTextDraft('');
        showToast('Teks berhasil dikirim.', 'success');
      }
    } catch (cause) {
      const pending = pendingTextAckRef.current;
      if (pending?.id === id) {
        window.clearTimeout(pending.timeout);
        pendingTextAckRef.current = null;
        pending.reject(new Error('Pengiriman teks gagal.'));
      }
      if (sendTaskRef.current === task) setError(cause instanceof Error ? cause.message : 'Pengiriman teks gagal.');
    } finally {
      if (sendTaskRef.current === task) {
        sendTaskRef.current = null;
        transferBusyRef.current = false;
        setTransferBusy(false);
      }
    }
  }

  async function copyReceivedText() {
    try {
      await navigator.clipboard.writeText(receivedText);
      showToast('Teks disalin.', 'success');
    } catch {
      await showAlert('Clipboard tidak tersedia. Pilih dan salin teks secara manual.', { title: 'Salin Teks' });
    }
  }

  async function copyPairing() {
    if (!pairingValue) return;
    try {
      await navigator.clipboard.writeText(pairingValue);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      await showAlert('Clipboard tidak tersedia. Gunakan tautan/kode yang terlihat atau pindai QR.', { title: 'Salin Pairing' });
    }
  }

  const statusLabel: Record<PairState, string> = {
    idle: 'Belum terhubung',
    preparing: 'Menyiapkan',
    waiting: 'Menunggu scan',
    answering: 'Jawaban siap',
    connecting: 'Menghubungkan',
    connected: 'Terhubung',
    failed: 'Perlu dicoba lagi',
  };

  return (
    <div className="fade-in" style={{ display: 'grid', gap: 16, minWidth: 0 }}>
      <PageHeader
        icon={<Send size={20} />}
        title="Mandala Send"
        subtitle="Kirim file langsung antar perangkat lewat koneksi peer-to-peer."
        right={<Chip tone={connected ? 'var(--good)' : pairState === 'failed' ? 'var(--bad)' : 'var(--muted)'}>{statusLabel[pairState]}</Chip>}
      />

      <SectionCard title="Pairing perangkat" icon={<QrCode size={16} color="var(--accent)" />}>
        <div style={{ display: 'grid', gap: 12 }}>
          <div className="send-pairing-note">
            <Wifi size={16} />
            <span>Pairing tanpa server. Hubungkan kedua perangkat ke Wi-Fi/LAN yang sama. Perlu pindai QR jawaban satu kali sebelum transfer dimulai.</span>
          </div>
          {!isRtcSupported() && <div role="alert" className="send-error">Browser ini tidak mendukung WebRTC DataChannel.</div>}
          {!window.isSecureContext && <div className="send-warning"><ShieldCheck size={15} /> Browser mungkin memblokir kamera/WebRTC karena halaman tidak memakai HTTPS atau localhost.</div>}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn-primary" onClick={() => void createPairing()} disabled={!isRtcSupported() || pairState === 'preparing'} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 14px' }}>
              {pairState === 'preparing' ? <LoaderCircle size={16} className="spin" /> : <QrCode size={16} />}
              Buat QR Pairing
            </button>
            <button className="btn-ghost" onClick={() => { setScanError(''); setScanOpen(true); }} disabled={!isRtcSupported()} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 14px' }}>
              <ScanLine size={16} /> Scan QR
            </button>
            {(pairState !== 'idle' || error) && <button className="btn-ghost" onClick={resetPairing} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 14px' }}><Square size={15} /> Reset</button>}
          </div>

          {peerMessage && <div className="send-peer-message" aria-live="polite">{connected ? <CheckCircle2 size={16} /> : <Wifi size={16} />}{peerMessage}</div>}
          {error && <div role="alert" className="send-error">{error}</div>}

          {pairingImage && (
            <div className="send-qr-panel">
              <div className="send-qr-image"><img src={pairingImage} alt={`QR ${pairState === 'waiting' ? 'offer pairing' : 'jawaban pairing'}`} /></div>
              <div className="send-qr-copy">
                <strong>{pairState === 'waiting' ? 'Pindai dari perangkat penerima' : 'Tunjukkan QR jawaban ke pengirim'}</strong>
                <span>{pairingValue.startsWith('http') ? 'Tautan akan membuka halaman Mandala Send dan membawa kode pairing.' : 'Buka Mandala Send di perangkat lain, lalu pindai atau tempel kode pairing.'}</span>
                <button className="btn-ghost" onClick={() => void copyPairing()} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7, padding: '8px 12px' }}>
                  <Clipboard size={15} /> {copied ? 'Tersalin' : 'Salin pairing'}
                </button>
                <details>
                  <summary>Lihat kode pairing</summary>
                  <textarea className="input send-code" readOnly value={pairingCode} aria-label="Kode pairing" />
                </details>
              </div>
            </div>
          )}

          <details className="send-manual">
            <summary>Tempel kode pairing secara manual</summary>
            <textarea className="input send-code" value={manualCode} onChange={(event) => setManualCode(event.target.value)} placeholder="Tempel kode Mandala Send atau tautan pairing" />
            <button className="btn-ghost" disabled={!manualCode.trim()} onClick={() => void handlePairingCode(manualCode)} style={{ padding: '8px 12px' }}>Gunakan kode</button>
          </details>
        </div>
      </SectionCard>

      <SectionCard title="Kirim file" icon={<FileUp size={16} color="var(--accent)" />}>
        <div style={{ display: 'grid', gap: 12 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <input ref={fileInputRef} type="file" multiple hidden onChange={pickFiles} />
            <button className="btn-ghost" onClick={() => fileInputRef.current?.click()} disabled={!connected || transferBusy} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '9px 13px' }}>
              <FileUp size={16} /> Pilih file
            </button>
              <span className="muted" style={{ fontSize: 11 }}>Maksimal 64 MiB per file untuk menjaga memori perangkat mobile.</span>
          </div>

          {files.length > 0 && (
            <div className="send-file-list">
              {files.map((file, index) => (
                <div className="send-file-row" key={`${file.name}-${file.lastModified}-${index}`}>
                  <div className="send-file-name"><span>{file.name}</span><small>{(file.size / (1024 * 1024)).toFixed(2)} MiB</small></div>
                  <button className="icon-button" disabled={transferBusy} onClick={() => setFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))} aria-label={`Hapus ${file.name} dari antrean`}><X size={16} /></button>
                </div>
              ))}
              <button className="btn-primary" onClick={() => void sendFiles()} disabled={!connected || transferBusy} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '10px 14px' }}>
                <Send size={16} /> Kirim {files.length} file
              </button>
            </div>
          )}

          {transfer && (
            <div className="send-transfer" aria-live="polite">
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <strong>{transfer.direction === 'send' ? 'Mengirim' : transfer.complete ? 'Diterima' : 'Menerima'}: {transfer.name}</strong>
                <span>{transfer.complete ? 'Dikonfirmasi penerima' : `${Math.floor((transfer.sent / Math.max(1, transfer.total)) * 100)}%`}</span>
              </div>
              <ProgressBar value={transfer.total ? (transfer.sent / transfer.total) * 100 : transfer.complete ? 100 : 0} />
              <small>{(transfer.sent / (1024 * 1024)).toFixed(2)} / {(transfer.total / (1024 * 1024)).toFixed(2)} MiB</small>
            </div>
          )}
          {incomingLabel && !transfer && <div className="send-peer-message"><Download size={15} />{incomingLabel}</div>}
        </div>
      </SectionCard>

      <SectionCard title="Kirim teks" icon={<Clipboard size={16} color="var(--accent)" />}>
        <div style={{ display: 'grid', gap: 10 }}>
          <label className="muted" htmlFor="send-text-draft">Pesan teks hingga 32 KiB</label>
          <textarea
            id="send-text-draft"
            className="input"
            rows={5}
            maxLength={MAX_TEXT_SIZE}
            value={textDraft}
            onChange={(event) => setTextDraft(event.target.value)}
            placeholder="Tulis atau tempel teks yang ingin dikirim..."
            style={{ resize: 'vertical', lineHeight: 1.5 }}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <small className="muted">{new TextEncoder().encode(textDraft).byteLength.toLocaleString()} / {MAX_TEXT_SIZE.toLocaleString()} byte</small>
            <button className="btn-primary" onClick={() => void sendText()} disabled={!connected || transferBusy || !textDraft.trim()} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '9px 13px' }}>
              <Send size={15} /> Kirim teks
            </button>
          </div>
          {receivedText && (
            <div className="send-text-preview">
              <div className="send-text-preview-header">
                <strong>Teks diterima</strong>
                <button className="btn-ghost" onClick={() => void copyReceivedText()} style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '7px 10px' }}>
                  <Clipboard size={14} /> Salin
                </button>
              </div>
              <pre>{receivedText}</pre>
            </div>
          )}
        </div>
      </SectionCard>

      <div className="send-security-note"><ShieldCheck size={16} /> File dan teks dikirim melalui WebRTC DataChannel terenkripsi DTLS. Koneksi hanya dibuat setelah pairing; setiap file/teks masuk memerlukan persetujuan penerima.</div>

      {scanOpen && (
        <div className="send-scan-backdrop" onClick={() => setScanOpen(false)}>
          <section className="send-scan-dialog" role="dialog" aria-modal="true" aria-label="Pindai QR Mandala Send" onClick={(event) => event.stopPropagation()}>
            <div className="send-scan-header"><div><span className="send-sheet-kicker">MANDALA SEND</span><h2>Scan QR pairing</h2></div><button className="icon-button" onClick={() => setScanOpen(false)} aria-label="Tutup scanner"><X size={20} /></button></div>
            <div className="send-camera-frame">
              <video ref={videoRef} muted playsInline />
              {!scanError && <div className="send-scan-reticle" />}
            </div>
            <div className="send-scan-status" role="status">{scanError || 'Membuka kamera...'}</div>
            <button className="btn-ghost" onClick={() => setScanOpen(false)} style={{ padding: '9px 12px' }}>Tutup kamera</button>
          </section>
        </div>
      )}
    </div>
  );
}