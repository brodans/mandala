import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CircleCheck,
  CircleX,
  Copy,
  FileKey2,
  FileUp,
  KeyRound,
  Play,
  ShieldCheck,
  Square,
} from 'lucide-react';
import { SectionCard, Metric, Chip, InfoNote, WarnNote, EmptyState, ProgressBar } from './ui';
import {
  COMMON_WIFI_PASSWORDS,
  parseCapture,
  parseWordlistText,
  testWordlist,
  verifyPassphrase,
  type CaptureAnalysis,
  type HandshakeEntry,
  type VerifyResult,
  type WordlistProgress,
  type WordlistResult,
} from '../lib/handshake';
import { showToast } from '../lib/toast';
import { addAppLog } from '../lib/logs';

const MAX_CAPTURE_BYTES = 128 * 1024 * 1024;
const MAX_WORDLIST_BYTES = 20 * 1024 * 1024;

function methodLabel(method: VerifyResult['method']): string {
  if (method === 'pmkid') return 'PMKID';
  if (method === 'mic-m2') return 'MIC EAPOL M2';
  if (method === 'mic-m3') return 'MIC EAPOL M3';
  return '-';
}

function entryToJson(entry: HandshakeEntry): Record<string, unknown> {
  return {
    bssid: entry.bssid,
    sta: entry.sta,
    ssid: entry.ssid,
    channel: entry.channel,
    keyVersion: entry.keyVersion,
    pmkid: entry.pmkid,
    m1: !!entry.m1,
    m2: !!entry.m2,
    m3: !!entry.m3,
    m4: !!entry.m4,
    complete: entry.complete,
    ready: entry.ready,
    frames: entry.frames.map((f) => ({
      message: f.message,
      keyInfo: `0x${f.keyInfo.toString(16).padStart(4, '0')}`,
      keyVersion: f.keyVersion,
      replay: f.replay,
      nonce: f.nonce,
      mic: f.mic,
    })),
  };
}

function VerificationOutcome({ result }: { result: VerifyResult }) {
  const tone = result.matched ? 'var(--good)' : result.supported ? 'var(--bad)' : 'var(--warn)';
  return (
    <div
      style={{
        marginTop: 12,
        padding: 12,
        borderRadius: 12,
        border: `1px solid color-mix(in srgb, ${tone} 35%, transparent)`,
        background: `color-mix(in srgb, ${tone} 8%, transparent)`,
        display: 'grid',
        gap: 6,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        {result.matched ? <CircleCheck size={16} color="var(--good)" /> : result.supported ? <CircleX size={16} color="var(--bad)" /> : <AlertTriangle size={16} color="var(--warn)" />}
        <strong style={{ fontSize: 13, color: tone }}>
          {result.matched ? 'KATA SANDI COCOK' : result.supported ? 'KATA SANDI TIDAK COCOK' : 'VERIFIKASI TIDAK DIDUKUNG'}
        </strong>
        {result.matched && <Chip tone="var(--good)">Metode: {methodLabel(result.method)}</Chip>}
      </div>
      <div style={{ fontSize: 12.5, color: 'var(--muted)', lineHeight: 1.6 }}>{result.note}</div>
    </div>
  );
}

export default function HandshakeAnalyzerCard() {
  const [fileName, setFileName] = useState('');
  const [parsing, setParsing] = useState(false);
  const [error, setError] = useState('');
  const [analysis, setAnalysis] = useState<CaptureAnalysis | null>(null);

  const [selectedId, setSelectedId] = useState('');
  const [ssidInput, setSsidInput] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<VerifyResult | null>(null);

  const [authorized, setAuthorized] = useState(false);
  const [wordText, setWordText] = useState('');
  const [wordFileName, setWordFileName] = useState('');
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<WordlistProgress | null>(null);
  const [wordResult, setWordResult] = useState<WordlistResult | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const entries = analysis?.entries || [];
  const selected = useMemo(
    () => entries.find((e) => e.id === selectedId) || entries[0] || null,
    [entries, selectedId],
  );

  const wordCount = useMemo(() => parseWordlistText(wordText).length, [wordText]);

  const resetEntryState = (entry: HandshakeEntry | null) => {
    if (running) abortRef.current?.abort();
    setSelectedId(entry?.id || '');
    setSsidInput(entry?.ssid || '');
    setPassphrase('');
    setShowPass(false);
    setVerifyResult(null);
    setWordResult(null);
    setProgress(null);
  };

  const onCaptureFile = async (file: File | null) => {
    if (!file) return;
    setError('');
    setAnalysis(null);
    resetEntryState(null);
    setFileName(file.name);
    if (file.size > MAX_CAPTURE_BYTES) {
      setError('Ukuran file melebihi 128 MB. Pecah capture atau ambil segmen handshake saja.');
      return;
    }
    setParsing(true);
    try {
      const buf = await file.arrayBuffer();
      const res = parseCapture(new Uint8Array(buf));
      setAnalysis(res);
      const first = res.entries[0] || null;
      resetEntryState(first);
      showToast(
        res.entries.length
          ? `${res.entries.length} kandidat handshake ditemukan.`
          : 'Capture terbaca, tetapi tidak ada handshake EAPOL.',
        res.entries.length ? 'success' : 'info',
      );
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Gagal membaca file capture.');
      showToast('File capture tidak dapat dianalisis.', 'error');
    } finally {
      setParsing(false);
    }
  };

  const onWordFile = async (file: File | null) => {
    if (!file) return;
    if (file.size > MAX_WORDLIST_BYTES) {
      showToast('File wordlist melebihi 20 MB.', 'error');
      return;
    }
    try {
      const text = await file.text();
      setWordText(text);
      setWordFileName(file.name);
      setWordResult(null);
      showToast(`Wordlist "${file.name}" dimuat.`, 'success');
    } catch {
      showToast('Gagal membaca file wordlist.', 'error');
    }
  };

  const runVerify = async () => {
    if (!selected) return;
    const ssid = ssidInput.trim() || selected.ssid;
    if (!ssid) {
      setVerifyResult({
        matched: false,
        method: 'none',
        supported: false,
        note: 'SSID kosong. Isi SSID jaringan target (dari beacon atau manual) untuk menurunkan PMK.',
      });
      return;
    }
    if (!passphrase) {
      showToast('Masukkan kata sandi yang ingin diuji.', 'warn');
      return;
    }
    setVerifying(true);
    setVerifyResult(null);
    try {
      const res = await verifyPassphrase(selected, ssidInput, passphrase);
      setVerifyResult(res);
      if (res.supported) {
        addAppLog(res.matched ? 'warn' : 'info', 'Handshake Audit', `Verifikasi kata sandi ${selected.ssid || selected.bssid}: ${res.matched ? 'cocok' : 'tidak cocok'} (${methodLabel(res.method)}).`);
        showToast(res.matched ? 'Kata sandi cocok dengan handshake.' : 'Kata sandi tidak cocok.', res.matched ? 'warn' : 'info');
      } else {
        showToast(res.note, 'warn', 4000);
      }
      setPassphrase('');
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Verifikasi gagal.';
      setVerifyResult({ matched: false, method: 'none', supported: false, note: msg });
      showToast(msg, 'error');
    } finally {
      setVerifying(false);
    }
  };

  const startWordTest = async () => {
    if (!selected) return;
    const ssid = ssidInput.trim() || selected.ssid;
    if (!ssid) {
      showToast('Isi SSID terlebih dahulu sebelum menguji wordlist.', 'warn');
      return;
    }
    if (!authorized) {
      showToast('Centang pernyataan otorisasi terlebih dahulu.', 'warn');
      return;
    }
    const words = parseWordlistText(wordText);
    if (!words.length) {
      showToast('Wordlist kosong. Muat daftar umum atau pilih file .txt.', 'warn');
      return;
    }
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setRunning(true);
    setWordResult(null);
    setProgress({ tested: 0, total: words.length, current: '' });
    try {
      const res = await testWordlist(selected, ssidInput, words, {
        signal: ctrl.signal,
        onProgress: (p) => {
          if (p.tested === p.total || p.tested % 5 === 0) setProgress(p);
        },
      });
      setWordResult(res);
      if (res.found) {
        showToast(`Kata sandi ditemukan setelah ${res.tested} percobaan: ${res.found}`, 'warn', 6000);
        addAppLog('warn', 'Handshake Audit', `Kata sandi lemah ditemukan pada ${selected.ssid || selected.bssid} setelah ${res.tested} percobaan.`);
      } else if (res.aborted) {
        showToast('Pengujian dihentikan.', 'info');
      } else if (res.unsupported) {
        showToast(res.note, 'warn', 4500);
      } else {
        showToast(`Selesai: ${res.tested} kata diuji, tidak ada yang cocok.`, 'info', 3500);
        addAppLog('info', 'Handshake Audit', `Wordlist diuji pada ${selected.ssid || selected.bssid}: ${res.tested} kata, tidak cocok.`);
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Pengujian wordlist gagal.';
      showToast(msg, 'error');
      setWordResult({ found: null, tested: 0, total: words.length, aborted: false, unsupported: true, note: msg });
    } finally {
      setRunning(false);
      abortRef.current = null;
    }
  };

  const stopWordTest = () => {
    abortRef.current?.abort();
  };

  const copySummary = async () => {
    if (!analysis) return;
    const payload = {
      file: fileName,
      format: analysis.format,
      linkType: analysis.linkType,
      packets: analysis.packets,
      dot11Packets: analysis.dot11Packets,
      eapolFrames: analysis.eapolFrames,
      beaconFrames: analysis.beaconFrames,
      ssids: analysis.ssids,
      entries: analysis.entries.map(entryToJson),
      warnings: analysis.warnings,
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      showToast('Ringkasan handshake disalin.', 'success');
    } catch {
      showToast('Gagal menyalin ringkasan.', 'error');
    }
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <SectionCard
        title="Analisis Handshake WPA/WPA2 (Offline)"
        icon={<FileKey2 size={16} color="var(--accent)" />}
        right={
          analysis ? (
            <button
              className="btn-ghost"
              onClick={copySummary}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 10px', fontSize: 12 }}
            >
              <Copy size={14} /> Copy Ringkasan
            </button>
          ) : undefined
        }
      >
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <label
            className="btn-primary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 7, cursor: parsing ? 'progress' : 'pointer', padding: '9px 14px', fontSize: 12.5 }}
          >
            <FileUp size={15} /> {parsing ? 'Menganalisis...' : 'Pilih File Capture'}
            <input
              type="file"
              accept=".cap,.pcap,.pcapng,.dump,application/vnd.tcpdump.pcap"
              style={{ display: 'none' }}
              disabled={parsing}
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                e.currentTarget.value = '';
                onCaptureFile(f).catch(() => {});
              }}
            />
          </label>
          <span style={{ fontSize: 12, color: 'var(--muted)', wordBreak: 'break-word' }}>
            {fileName || 'Belum ada file. Format didukung: .cap, .pcap, .pcapng (802.11 / radiotap).'}
          </span>
        </div>

        {error && (
          <WarnNote>
            <strong>Gagal:</strong> {error}
          </WarnNote>
        )}

        {!analysis && !error && (
          <InfoNote>
            Fitur ini adalah versi native dari alur verifikasi handshake di <strong>wifi.py</strong> dan <strong>Fluxion Handshake
            Snooper</strong>: file capture yang Anda buat sendiri (mis. dengan <code>airodump-ng</code>, <code>tcpdump</code>, atau
            perangkat monitor mode) dianalisis langsung di perangkat — tanpa shell, tanpa upload, tanpa jaringan. Mandala tidak
            menjalankan monitor mode, deauthentication, atau pembuatan access point palsu.
          </InfoNote>
        )}

        {analysis && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10, marginTop: 14 }}>
              <Metric label="Format" value={analysis.format.toUpperCase()} sub={`Linktype ${analysis.linkType}`} />
              <Metric label="Paket" value={analysis.packets} sub={`${analysis.dot11Packets} frame 802.11`} />
              <Metric label="EAPOL-Key" value={analysis.eapolFrames} sub={`${analysis.beaconFrames} beacon/probe`} />
              <Metric label="Kandidat" value={analysis.entries.length} sub="Pasangan AP ↔ STA" />
              <Metric label="Ukuran" value={`${(analysis.bytes / 1024).toFixed(1)} KB`} sub={fileName || '-'} />
            </div>

            {analysis.ssids.length > 0 && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 12 }}>
                {analysis.ssids.slice(0, 12).map((s) => (
                  <Chip key={s.bssid}>{s.ssid}{s.channel ? ` · CH ${s.channel}` : ''} · {s.bssid}</Chip>
                ))}
                {analysis.ssids.length > 12 && <Chip>+{analysis.ssids.length - 12} SSID</Chip>}
              </div>
            )}

            {analysis.warnings.map((w, i) => (
              <WarnNote key={i}>{w}</WarnNote>
            ))}

            {analysis.entries.length === 0 ? (
              <EmptyState
                icon={<AlertTriangle size={20} />}
                text="Tidak ada handshake 4-way yang dapat diverifikasi pada file ini. Pastikan capture berisi frame EAPOL-Key (bukan hanya data terenkripsi) dan diambil saat klien terhubung/ases ulang ke AP."
              />
            ) : (
              <div style={{ display: 'grid', gap: 12, marginTop: 14 }}>
                <div style={{ display: 'grid', gap: 8 }}>
                  {entries.map((entry) => {
                    const active = selected?.id === entry.id;
                    return (
                      <button
                        key={entry.id}
                        onClick={() => resetEntryState(entry)}
                        style={{
                          textAlign: 'left',
                          padding: 12,
                          borderRadius: 14,
                          border: `1px solid ${active ? 'color-mix(in srgb, var(--accent) 45%, transparent)' : 'var(--border-subtle)'}`,
                          background: active ? 'color-mix(in srgb, var(--accent) 8%, transparent)' : 'rgba(255,255,255,0.02)',
                          color: 'var(--text)',
                          cursor: 'pointer',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: 13.5 }}>{entry.ssid || '(SSID tidak ada di capture)'}</strong>
                          <Chip tone={entry.complete ? 'var(--good)' : entry.ready ? 'var(--accent)' : 'var(--warn)'}>
                            {entry.complete ? 'Lengkap M1–M4' : entry.ready ? 'Siap Diverifikasi' : 'Belum Lengkap'}
                          </Chip>
                          {entry.pmkid && <Chip tone="var(--good)">PMKID</Chip>}
                          <Chip tone={entry.keyVersion === 3 ? 'var(--warn)' : undefined}>Key v{entry.keyVersion}</Chip>
                          {entry.channel ? <Chip>CH {entry.channel}</Chip> : null}
                        </div>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                          {[
                            ['M1', !!entry.m1],
                            ['M2', !!entry.m2],
                            ['M3', !!entry.m3],
                            ['M4', !!entry.m4],
                          ].map(([label, has]) => (
                            <Chip key={String(label)} tone={has ? 'var(--good)' : 'var(--muted)'}>
                              {String(label)} {has ? '✓' : '—'}
                            </Chip>
                          ))}
                        </div>
                        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 7, fontSize: 11, color: 'var(--muted)', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}>
                          <span>AP {entry.bssid}</span>
                          <span>STA {entry.sta}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {selected && (
                  <div className="card-soft" style={{ padding: 14, display: 'grid', gap: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <ShieldCheck size={16} color="var(--accent)" />
                      <strong style={{ fontSize: 14 }}>Detail Handshake</strong>
                      <Chip>AP {selected.bssid}</Chip>
                      <Chip>STA {selected.sta}</Chip>
                      {selected.pmkid && <Chip tone="var(--good)">PMKID {selected.pmkid.slice(0, 12)}…</Chip>}
                    </div>

                    <div style={{ display: 'grid', gap: 8 }}>
                      <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)' }} htmlFor="handshake-ssid">SSID Jaringan</label>
                      <input
                        id="handshake-ssid"
                        className="input"
                        value={ssidInput}
                        onChange={(e) => { setSsidInput(e.target.value); setVerifyResult(null); }}
                        placeholder="Nama SSID (wajib untuk PMK, mis. Mandala-Office)"
                        autoComplete="off"
                      />
                      <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                        {selected.ssid
                          ? 'Terisi otomatis dari beacon di dalam capture; koreksi bila perlu.'
                          : 'Beacon SSID tidak ditemukan di capture — masukkan SSID jaringan target secara manual.'}
                      </div>
                    </div>

                    <div
                      style={{
                        padding: 12,
                        borderRadius: 12,
                        border: '1px solid var(--border-subtle)',
                        background: 'rgba(255,255,255,0.02)',
                        display: 'grid',
                        gap: 10,
                      }}
                    >
                      <label
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: 9,
                          fontSize: 12.5,
                          color: 'var(--text)',
                          lineHeight: 1.55,
                          cursor: 'pointer',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={authorized}
                          onChange={(e) => { setAuthorized(e.target.checked); if (!e.target.checked) { setVerifyResult(null); setWordResult(null); } }}
                          style={{ marginTop: 3, accentColor: 'var(--accent)', width: 16, height: 16 }}
                        />
                        <span>
                          Saya pemilik jaringan ini atau memiliki izin tertulis untuk menguji keamanannya. Pengujian kata sandi hanya
                          dilakukan offline terhadap file capture milik saya sendiri.
                        </span>
                      </label>

                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <div style={{ position: 'relative', flex: '1 1 220px', minWidth: 0 }}>
                          <input
                            className="input"
                            type={showPass ? 'text' : 'password'}
                            value={passphrase}
                            onChange={(e) => { setPassphrase(e.target.value); setVerifyResult(null); }}
                            placeholder="Kata sandi kandidat (min. 8 karakter)"
                            autoComplete="off"
                            style={{ paddingRight: 76 }}
                          />
                          <button
                            type="button"
                            className="btn-ghost"
                            onClick={() => setShowPass((v) => !v)}
                            style={{ position: 'absolute', right: 6, top: 5, padding: '5px 8px', fontSize: 11 }}
                          >
                            {showPass ? 'Sembunyi' : 'Lihat'}
                          </button>
                        </div>
                        <button
                          className="btn-primary"
                          onClick={() => { runVerify().catch(() => {}); }}
                          disabled={!authorized || verifying || !selected.ready}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                        >
                          <KeyRound size={15} /> {verifying ? 'Memeriksa...' : 'Verifikasi'}
                        </button>
                      </div>
                      {!selected.ready && (
                        <div style={{ fontSize: 12, color: 'var(--warn)' }}>
                          Handshake ini belum memiliki kombinasi M2 + ANonce/PMKID yang bisa diverifikasi. Untuk WPA3 (AES-CMAC) hanya
                          PMKID yang didukung.
                        </div>
                      )}
                      {verifyResult && <VerificationOutcome result={verifyResult} />}
                    </div>

                    <div
                      style={{
                        padding: 12,
                        borderRadius: 12,
                        border: '1px solid var(--border-subtle)',
                        background: 'rgba(255,255,255,0.02)',
                        display: 'grid',
                        gap: 10,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: 13 }}>Uji Kamus (Wordlist)</strong>
                        <Chip>{wordCount} kata</Chip>
                        {wordFileName && <Chip>{wordFileName}</Chip>}
                      </div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button
                          className="btn-ghost"
                          onClick={() => { setWordText(COMMON_WIFI_PASSWORDS.join('\n')); setWordFileName(''); setWordResult(null); showToast(`${COMMON_WIFI_PASSWORDS.length} kata sandi umum dimuat.`, 'info'); }}
                          disabled={running}
                          style={{ padding: '7px 10px', fontSize: 12 }}
                        >
                          Muat Daftar Umum
                        </button>
                        <label className="btn-ghost" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 10px', fontSize: 12, cursor: running ? 'not-allowed' : 'pointer', opacity: running ? 0.5 : 1 }}>
                          <FileUp size={13} /> Impor .txt
                          <input
                            type="file"
                            accept=".txt,.lst,.dic,text/plain"
                            style={{ display: 'none' }}
                            disabled={running}
                            onChange={(e) => {
                              const f = e.target.files?.[0] || null;
                              e.currentTarget.value = '';
                              onWordFile(f).catch(() => {});
                            }}
                          />
                        </label>
                        <button
                          className="btn-ghost"
                          onClick={() => { setWordText(''); setWordFileName(''); setWordResult(null); setProgress(null); }}
                          disabled={running || !wordText}
                          style={{ padding: '7px 10px', fontSize: 12 }}
                        >
                          Kosongkan
                        </button>
                      </div>
                      <textarea
                        className="input"
                        value={wordText}
                        onChange={(e) => { setWordText(e.target.value); setWordResult(null); }}
                        placeholder={'Satu kata sandi per baris…\n12345678\npassword123'}
                        rows={5}
                        spellCheck={false}
                        disabled={running}
                        style={{ resize: 'vertical', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 12, lineHeight: 1.5 }}
                      />
                      {running && progress && (
                        <div style={{ display: 'grid', gap: 6 }}>
                          <ProgressBar value={progress.total ? (progress.tested / progress.total) * 100 : 0} color="var(--accent)" />
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 11.5, color: 'var(--muted)' }}>
                            <span>{progress.tested} / {progress.total} kata diuji</span>
                            <span style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '55%' }}>
                              {progress.current}
                            </span>
                          </div>
                        </div>
                      )}
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {!running ? (
                          <button
                            className="btn-primary"
                            onClick={() => { startWordTest().catch(() => {}); }}
                            disabled={!authorized || !selected.ready || !wordText.trim() || !(ssidInput.trim() || selected.ssid)}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                          >
                            <Play size={15} /> Mulai Uji Wordlist
                          </button>
                        ) : (
                          <button
                            className="btn-danger"
                            onClick={stopWordTest}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                          >
                            <Square size={14} /> Hentikan
                          </button>
                        )}
                        {!authorized && (
                          <span style={{ fontSize: 12, color: 'var(--warn)', alignSelf: 'center' }}>
                            Centang pernyataan otorisasi di atas untuk mengaktifkan pengujian.
                          </span>
                        )}
                      </div>

                      {wordResult && (
                        <div
                          style={{
                            padding: 12,
                            borderRadius: 12,
                            border: `1px solid color-mix(in srgb, ${wordResult.found ? 'var(--bad)' : wordResult.unsupported ? 'var(--warn)' : 'var(--good)'} 35%, transparent)`,
                            background: `color-mix(in srgb, ${wordResult.found ? 'var(--bad)' : wordResult.unsupported ? 'var(--warn)' : 'var(--good)'} 8%, transparent)`,
                            display: 'grid',
                            gap: 6,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            {wordResult.found ? <AlertTriangle size={16} color="var(--bad)" /> : wordResult.unsupported ? <AlertTriangle size={16} color="var(--warn)" /> : <CircleCheck size={16} color="var(--good)" />}
                            <strong style={{ fontSize: 13, color: wordResult.found ? 'var(--bad)' : wordResult.unsupported ? 'var(--warn)' : 'var(--good)' }}>
                              {wordResult.found ? 'KATA SANDI LEMAH DITEMUKAN' : wordResult.unsupported ? 'TIDAK DIDUKUNG' : wordResult.aborted ? 'DIHENTIKAN' : 'TIDAK DITEMUKAN'}
                            </strong>
                            <Chip>{wordResult.tested}/{wordResult.total} diuji</Chip>
                          </div>
                          {wordResult.found && (
                            <div style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 14, fontWeight: 800, color: 'var(--text)', wordBreak: 'break-all' }}>
                              {wordResult.found}
                            </div>
                          )}
                          <div style={{ fontSize: 12.5, color: 'var(--muted)', lineHeight: 1.6 }}>{wordResult.note}</div>
                        </div>
                      )}
                    </div>

                    <InfoNote>
                      Semua derivasi kunci (PBKDF2-HMAC-SHA1 4096 iterasi, PRF-512, MIC) berjalan lokal di WebCrypto perangkat. Uji
                      wordlist dibatasi maksimal 20.000 baris per pengujian dan dapat dihentikan kapan saja. Temuan kata sandi lemah
                      sebaiknya segera ditindaklanjuti dengan mengganti kata sandi Wi-Fi dan menonaktifkan WPS.
                    </InfoNote>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </SectionCard>
    </div>
  );
}
