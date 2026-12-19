import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Download, Image as ImageIcon, MapPin, RefreshCw, Settings2, SwitchCamera, Trash2, Type } from 'lucide-react';
import { PageHeader, SectionCard } from '../components/ui';
import CustomSelect from '../components/CustomSelect';
import { showAlert } from '../lib/uiDialog';
import { reverseGeocode, saveImageBase64 } from '../lib/bridge';

type WmType = 'default' | 'simple';
type WmConfig = {
  title: string;
  subtitleLabel: string;
  subtitleValue: string;
  address: string;
  lat: string;
  lng: string;
  color: string;
  type: WmType;
  showCoords: boolean;
  showDate: boolean;
  showAddress: boolean;
  showSubtitle: boolean;
  logoDataUrl: string; // empty => default mandala
  fontTitle: number;
  fontBody: number;
};

const KEY = 'mandala_camera_wm_v1';
const PRESET_KEY = 'mandala_camera_presets_v1';

type WmPreset = { id: string; name: string; cfg: WmConfig };

function loadPresets(): WmPreset[] {
  try {
    const raw = localStorage.getItem(PRESET_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch { return []; }
}

function savePresets(list: WmPreset[]) {
  try { localStorage.setItem(PRESET_KEY, JSON.stringify(list.slice(0, 30))); } catch {}
}

async function shrinkDataUrl(dataUrl: string, maxSize = 256): Promise<string> {
  try {
    const img = await loadImage(dataUrl);
    const scale = Math.min(1, maxSize / Math.max(img.width || maxSize, img.height || maxSize));
    const w = Math.max(1, Math.round((img.width || maxSize) * scale));
    const h = Math.max(1, Math.round((img.height || maxSize) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return dataUrl;
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/png');
  } catch { return dataUrl; }
}
const defaultConfig: WmConfig = {
  title: 'MANDALA MAPS',
  subtitleLabel: 'Petugas',
  subtitleValue: '',
  address: '',
  lat: '',
  lng: '',
  color: '#facc15',
  type: 'default',
  showCoords: true,
  showDate: true,
  showAddress: true,
  showSubtitle: true,
  logoDataUrl: '',
  fontTitle: 1,
  fontBody: 1,
};

function loadConfig(): WmConfig {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultConfig;
    return { ...defaultConfig, ...JSON.parse(raw) };
  } catch { return defaultConfig; }
}

function saveConfig(c: WmConfig) {
  try { localStorage.setItem(KEY, JSON.stringify(c)); } catch {}
}

function fmtDate(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}-${pad(d.getMonth()+1)}-${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const words = (text || '').split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(next).width > maxWidth && cur) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 4);
}

async function loadImage(src: string): Promise<HTMLImageElement> {
  return await new Promise((res, rej) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = src;
  });
}

export default function CameraTab() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const startReqRef = useRef(0);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  const [captured, setCaptured] = useState<string>('');
  const [cfg, setCfg] = useState<WmConfig>(loadConfig);
  const [busyGeo, setBusyGeo] = useState(false);
  const [presets, setPresets] = useState<WmPreset[]>(loadPresets);
  const [presetName, setPresetName] = useState('');

  useEffect(() => { saveConfig(cfg); }, [cfg]);

  const stopCamera = () => {
    try {
      const video = videoRef.current;
      if (video) {
        video.pause();
        video.srcObject = null;
      }
    } catch {}
    try { streamRef.current?.getTracks().forEach(t => t.stop()); } catch {}
    streamRef.current = null;
    setReady(false);
  };

  const startCamera = async (face = facing) => {
    const req = ++startReqRef.current;
    setError('');
    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: face }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      if (req !== startReqRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        // Wait for metadata so play() is stable.
        await new Promise<void>((resolve) => {
          if (video.readyState >= 1) return resolve();
          const onReady = () => { video.removeEventListener('loadedmetadata', onReady); resolve(); };
          video.addEventListener('loadedmetadata', onReady);
          setTimeout(() => { video.removeEventListener('loadedmetadata', onReady); resolve(); }, 1200);
        });
        if (req !== startReqRef.current || video.srcObject !== stream) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        try {
          await video.play();
        } catch (e: any) {
          const name = e?.name || '';
          // Ignore interruption caused by rapid source changes; retry once.
          if (name === 'AbortError') {
            await new Promise((r) => setTimeout(r, 150));
            if (req === startReqRef.current && video.srcObject === stream) {
              try { await video.play(); } catch (e2: any) {
                if (e2?.name !== 'AbortError') throw e2;
              }
            }
          } else if (name === 'NotAllowedError') {
            throw e;
          } else {
            throw e;
          }
        }
      }
      if (req !== startReqRef.current) return;
      setReady(true);
    } catch (e: any) {
      if (req !== startReqRef.current) return;
      setError(e?.message || 'Kamera tidak bisa diakses. Pastikan izin kamera diberikan.');
      setReady(false);
    }
  };

  useEffect(() => {
    startCamera(facing).catch(() => {});
    return () => stopCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const switchCamera = async () => {
    const next = facing === 'environment' ? 'user' : 'environment';
    setFacing(next);
    await startCamera(next);
  };

  const useCurrentLocation = async () => {
    setBusyGeo(true);
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
      });
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      let address = '';
      try {
        const rg = await reverseGeocode(lat, lng);
        if (rg?.ok && rg.display) address = rg.display;
      } catch {}
      setCfg(c => ({
        ...c,
        lat: lat.toFixed(6),
        lng: lng.toFixed(6),
        address: address || c.address,
        showAddress: address ? true : c.showAddress,
      }));
    } catch (e: any) {
      showAlert(e?.message || 'Gagal mengambil lokasi. Aktifkan GPS dan izin lokasi.', { title: 'Lokasi Gagal' });
    } finally {
      setBusyGeo(false);
    }
  };

  const capture = async () => {
    const video = videoRef.current;
    if (!video || !ready) {
      showAlert('Kamera belum siap.', { title: 'Kamera' });
      return;
    }
    const w = video.videoWidth || 1280;
    const h = video.videoHeight || 720;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // draw video
    ctx.drawImage(video, 0, 0, w, h);

    // watermark
    const pad = Math.max(16, Math.round(w * 0.022));
    const bar = Math.max(4, Math.round(w * 0.006));
    const logoSize = Math.max(44, Math.round(w * 0.075));
    const titleSize = Math.round(Math.max(18, logoSize * 0.42) * cfg.fontTitle);
    const bodySize = Math.round(Math.max(12, logoSize * 0.28) * cfg.fontBody);
    const lineH = Math.round(bodySize * 1.35);
    const dateStr = fmtDate(new Date());
    const coordStr = (cfg.lat && cfg.lng) ? `${Number(cfg.lat).toFixed(6)}, ${Number(cfg.lng).toFixed(6)}` : '';
    const addr = cfg.showAddress ? cfg.address.trim() : '';
    const subtitle = (cfg.showSubtitle && (cfg.subtitleLabel || cfg.subtitleValue)) ? `${cfg.subtitleLabel || 'Info'}: ${cfg.subtitleValue || '-'}` : '';

    ctx.font = `${bodySize}px system-ui, sans-serif`;
    const rightPad = pad;
    const textX = bar + pad + logoSize + Math.round(pad * 0.6);
    const maxTextW = w - textX - rightPad;
    const addrLines = addr ? wrapText(ctx, addr, maxTextW) : [];

    const rows: string[] = [];
    rows.push('__TITLE__');
    if (subtitle) rows.push(subtitle);
    if (cfg.showDate) rows.push(dateStr);
    rows.push(...addrLines);
    if (cfg.showCoords && coordStr) rows.push(coordStr);

    if (cfg.type === 'simple') {
      const simplePad = Math.max(10, Math.round(w * 0.014));
      const simpleLines = [cfg.title || 'MANDALA MAPS', ...(cfg.showDate ? [dateStr] : []), ...(cfg.showCoords && coordStr ? [coordStr] : []), ...(addr ? [addr] : [])];
      ctx.font = `bold ${Math.max(14, Math.round(w*0.03)*cfg.fontTitle)}px system-ui, sans-serif`;
      const titleH = Math.max(14, Math.round(w*0.03)*cfg.fontTitle);
      ctx.font = `${Math.max(11, Math.round(w*0.02)*cfg.fontBody)}px system-ui, sans-serif`;
      const bodyH = Math.max(11, Math.round(w*0.02)*cfg.fontBody);
      const boxH = simplePad*2 + titleH + (simpleLines.length-1) * Math.round(bodyH*1.4);
      const boxW = Math.min(w - simplePad*2, Math.max(220, ...simpleLines.map((l,i)=>{ ctx.font = i===0 ? `bold ${titleH}px system-ui,sans-serif` : `${bodyH}px system-ui,sans-serif`; return ctx.measureText(l).width + simplePad*2; })));
      const bx = simplePad; const by = h - boxH - simplePad;
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(bx, by, boxW, boxH);
      ctx.fillStyle = cfg.color || '#facc15';
      ctx.fillRect(bx, by, Math.max(3, bar-1), boxH);
      let ty2 = by + simplePad + titleH;
      ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 3;
      ctx.fillStyle = cfg.color || '#facc15';
      ctx.font = `bold ${titleH}px system-ui, sans-serif`;
      ctx.fillText(simpleLines[0], bx + simplePad + 8, ty2);
      ctx.fillStyle = '#fff';
      ctx.font = `${bodyH}px system-ui, sans-serif`;
      for (let i=1;i<simpleLines.length;i++){ ty2 += Math.round(bodyH*1.4); ctx.fillText(simpleLines[i], bx + simplePad + 8, ty2); }
      ctx.shadowBlur = 0;
    } else {
      const contentH = Math.round(titleSize * 1.25) + (rows.length - 1) * lineH + pad * 1.6;
      const wmH = Math.max(Math.round(logoSize + pad * 1.6), contentH + pad);
      const y0 = h - wmH;

      // gradient bg
      const g = ctx.createLinearGradient(0, y0, 0, h);
      g.addColorStop(0, 'rgba(2,6,18,0.20)');
      g.addColorStop(0.55, 'rgba(2,6,18,0.72)');
      g.addColorStop(1, 'rgba(2,6,18,0.88)');
      ctx.fillStyle = g;
      ctx.fillRect(0, y0, w, wmH);

      // side bar
      ctx.fillStyle = cfg.color || '#facc15';
      ctx.fillRect(0, y0, bar, wmH);

      // logo
      const logoSrc = cfg.logoDataUrl || '/mandala.png';
      try {
        const img = await loadImage(logoSrc);
        const ly = y0 + Math.round((wmH - logoSize) / 2);
        ctx.save();
        ctx.beginPath();
        const r = Math.round(logoSize * 0.18);
        const lx = bar + Math.round(pad * 0.5);
        ctx.moveTo(lx + r, ly);
        ctx.arcTo(lx + logoSize, ly, lx + logoSize, ly + logoSize, r);
        ctx.arcTo(lx + logoSize, ly + logoSize, lx, ly + logoSize, r);
        ctx.arcTo(lx, ly + logoSize, lx, ly, r);
        ctx.arcTo(lx, ly, lx + logoSize, ly, r);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(img, lx, ly, logoSize, logoSize);
        ctx.restore();
      } catch {
        // ignore logo failure
      }

      // text
      let ty = y0 + pad + titleSize;
      ctx.textBaseline = 'alphabetic';
      ctx.shadowColor = 'rgba(0,0,0,0.65)';
      ctx.shadowBlur = 4;
      ctx.shadowOffsetY = 1;
      ctx.fillStyle = cfg.color || '#facc15';
      ctx.font = `bold ${titleSize}px system-ui, sans-serif`;
      ctx.fillText(cfg.title || 'MANDALA MAPS', textX, ty);

      ctx.fillStyle = '#ffffff';
      ctx.font = `${bodySize}px system-ui, sans-serif`;
      for (let i = 1; i < rows.length; i++) {
        ty += lineH;
        ctx.fillText(rows[i], textX, ty);
      }

      // small coords badge (default style extra)
      if (cfg.showCoords && coordStr) {
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
        const badge = `📍 ${coordStr}`;
        ctx.font = `bold ${Math.max(11, Math.round(bodySize * 0.9))}px ui-monospace, monospace`;
        const bw = ctx.measureText(badge).width + 18;
        const bh = Math.round(bodySize * 1.7);
        const bx = w - bw - pad;
        const by = y0 + pad;
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        const rr = 10;
        ctx.beginPath();
        ctx.moveTo(bx+rr, by); ctx.arcTo(bx+bw, by, bx+bw, by+bh, rr); ctx.arcTo(bx+bw, by+bh, bx, by+bh, rr); ctx.arcTo(bx, by+bh, bx, by, rr); ctx.arcTo(bx, by, bx+bw, by, rr); ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.2)';
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.fillText(badge, bx + 9, by + bh - Math.round(bh * 0.28));
      }
    }

    setCaptured(canvas.toDataURL('image/jpeg', 0.92));
  };

  const download = () => {
    if (!captured) return;
    const name = `mandala-camera-${Date.now()}.jpg`;
    const res = saveImageBase64(name, captured);
    if (!res?.ok) {
      // fallback
      const a = document.createElement('a');
      a.href = captured;
      a.download = name;
      a.click();
    } else {
      showAlert(res.message || 'Foto disimpan.', { title: 'Tersimpan' });
    }
  };

  const onPickLogo = async (file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) { showAlert('File harus berupa gambar.', { title: 'Logo' }); return; }
    const data = await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result || ''));
      r.onerror = () => reject(new Error('Gagal membaca file'));
      r.readAsDataURL(file);
    });
    const small = await shrinkDataUrl(data, 256);
    setCfg(c => ({ ...c, logoDataUrl: small }));
  };

  const savePreset = () => {
    const name = (presetName || cfg.title || 'Preset').trim().slice(0, 40);
    const item: WmPreset = { id: String(Date.now()), name, cfg: { ...cfg } };
    const next = [item, ...presets.filter((p) => p.name !== name)].slice(0, 30);
    setPresets(next);
    savePresets(next);
    setPresetName('');
    showAlert(`Preset "${name}" disimpan.`, { title: 'Preset Watermark' });
  };

  const applyPreset = (p: WmPreset) => {
    setCfg({ ...defaultConfig, ...p.cfg });
  };

  const deletePreset = (id: string) => {
    const next = presets.filter((p) => p.id !== id);
    setPresets(next);
    savePresets(next);
  };

  const coordText = useMemo(() => (cfg.lat && cfg.lng ? `${cfg.lat}, ${cfg.lng}` : '-'), [cfg.lat, cfg.lng]);

  return (
    <div className="fade-in" style={{ display: 'grid', gap: 16, minWidth: 0 }}>
      <PageHeader
        icon={<Camera size={20} />}
        title="Kamera Watermark"
        subtitle="Ambil foto dengan watermark kustom (judul/logo/lokasi/waktu/koordinat). Default: MANDALA MAPS."
        right={
          <div style={{ display:'flex', gap: 8, flexWrap:'wrap' }}>
            <button className="btn-ghost" onClick={switchCamera} style={{ padding:'8px 10px', display:'inline-flex', alignItems:'center', gap: 6 }}><SwitchCamera size={14}/> Ganti Kamera</button>
            <button className="btn-ghost" onClick={() => startCamera(facing)} style={{ padding:'8px 10px', display:'inline-flex', alignItems:'center', gap: 6 }}><RefreshCw size={14}/> Reload</button>
          </div>
        }
      />

      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: 16 }}>
        <SectionCard title="Preview Kamera" icon={<Camera size={16} color="var(--accent)" />} right={<span className="chip" style={{ color: ready ? 'var(--good)' : 'var(--warn)' }}>{ready ? 'Siap' : 'Belum siap'}</span>}>
          <div style={{ borderRadius: 16, overflow:'hidden', border:'1px solid var(--border-subtle)', background:'#000', position:'relative', aspectRatio:'3/4', maxHeight: 520 }}>
            <video ref={videoRef} playsInline muted autoPlay style={{ width:'100%', height:'100%', objectFit:'cover', display:'block' }} />
            {/* Live watermark preview overlay */}
            <div style={{ position:'absolute', left:0, right:0, bottom:0, padding:'14px 12px 10px', background:'linear-gradient(to top, rgba(2,6,18,0.88), rgba(2,6,18,0.55) 55%, rgba(2,6,18,0.0))', pointerEvents:'none' }}>
              <div style={{ display:'flex', gap: 10, alignItems:'flex-end' }}>
                <div style={{ width: 4, alignSelf:'stretch', background: cfg.color || '#facc15', borderRadius: 3, flexShrink:0 }} />
                <img src={cfg.logoDataUrl || '/mandala.png'} alt="" style={{ width: 44, height: 44, borderRadius: 10, objectFit:'cover', border:'1px solid rgba(255,255,255,0.15)', background:'rgba(0,0,0,0.2)', flexShrink:0 }} />
                <div style={{ minWidth:0, flex:1 }}>
                  <div style={{ color: cfg.color || '#facc15', fontWeight: 900, fontSize: 16, lineHeight: 1.15, textShadow:'0 1px 3px rgba(0,0,0,0.8)' }}>{cfg.title || 'MANDALA MAPS'}</div>
                  {cfg.showSubtitle && (cfg.subtitleLabel || cfg.subtitleValue) && <div style={{ color:'#fff', fontSize: 11, marginTop: 3, textShadow:'0 1px 3px rgba(0,0,0,0.8)' }}>{cfg.subtitleLabel || 'Info'}: {cfg.subtitleValue || '-'}</div>}
                  {cfg.showDate && <div style={{ color:'#fff', fontSize: 11, marginTop: 2, textShadow:'0 1px 3px rgba(0,0,0,0.8)' }}>{fmtDate(new Date())}</div>}
                  {cfg.showAddress && cfg.address.trim() && <div style={{ color:'#fff', fontSize: 11, marginTop: 2, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis', textShadow:'0 1px 3px rgba(0,0,0,0.8)' }}>{cfg.address}</div>}
                  {cfg.showCoords && (cfg.lat || cfg.lng) && <div style={{ color:'#fff', fontSize: 10.5, marginTop: 2, fontFamily:'ui-monospace,monospace', textShadow:'0 1px 3px rgba(0,0,0,0.8)' }}>{coordText}</div>}
                </div>
              </div>
            </div>
            {!ready && (
              <div style={{ position:'absolute', inset:0, display:'flex', alignItems:'center', justifyContent:'center', padding: 16, textAlign:'center', color:'#fff', background:'rgba(0,0,0,0.45)' }}>
                <div>
                  <div style={{ fontWeight: 800, marginBottom: 6 }}>Kamera belum aktif</div>
                  <div style={{ fontSize: 12, opacity: .9 }}>{error || 'Klik Reload dan izinkan akses kamera.'}</div>
                </div>
              </div>
            )}
          </div>
          {error && <div style={{ marginTop: 10, fontSize: 12, color: 'var(--bad)', lineHeight: 1.6 }}>{error}</div>}
          <div style={{ display:'flex', gap: 10, flexWrap:'wrap', marginTop: 12 }}>
            <button className="btn-primary" onClick={capture} disabled={!ready} style={{ display:'inline-flex', alignItems:'center', gap: 8 }}><Camera size={16}/> Ambil Foto + Watermark</button>
            <button className="btn-ghost" onClick={useCurrentLocation} disabled={busyGeo} style={{ display:'inline-flex', alignItems:'center', gap: 8 }}><MapPin size={16}/>{busyGeo ? 'Mengambil Lokasi...' : 'Pakai Lokasi Saat Ini'}</button>
          </div>
        </SectionCard>

        <SectionCard title="Pengaturan Watermark" icon={<Settings2 size={16} color="var(--accent)" />}>
          <div style={{ display:'grid', gap: 10 }}>
            <label style={{ display:'grid', gap: 6 }}>
              <span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700 }}>Judul (default Mandala Maps)</span>
              <input className="input" value={cfg.title} onChange={e => setCfg(c => ({ ...c, title: e.target.value }))} placeholder="MANDALA MAPS" />
            </label>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(2, minmax(0,1fr))', gap: 10 }}>
              <label style={{ display:'grid', gap: 6 }}>
                <span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700 }}>Label Info</span>
                <input className="input" value={cfg.subtitleLabel} onChange={e => setCfg(c => ({ ...c, subtitleLabel: e.target.value }))} placeholder="Petugas / Danru" />
              </label>
              <label style={{ display:'grid', gap: 6 }}>
                <span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700 }}>Isi Info</span>
                <input className="input" value={cfg.subtitleValue} onChange={e => setCfg(c => ({ ...c, subtitleValue: e.target.value }))} placeholder="Nama / Unit" />
              </label>
            </div>
            <label style={{ display:'grid', gap: 6 }}>
              <span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700 }}>Alamat / Lokasi Teks</span>
              <textarea className="input" value={cfg.address} onChange={e => setCfg(c => ({ ...c, address: e.target.value }))} placeholder="Alamat lokasi..." style={{ minHeight: 72, resize: 'vertical' }} />
            </label>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(2, minmax(0,1fr))', gap: 10 }}>
              <label style={{ display:'grid', gap: 6 }}>
                <span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700 }}>Latitude</span>
                <input className="input" value={cfg.lat} onChange={e => setCfg(c => ({ ...c, lat: e.target.value }))} placeholder="-7.6298" />
              </label>
              <label style={{ display:'grid', gap: 6 }}>
                <span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700 }}>Longitude</span>
                <input className="input" value={cfg.lng} onChange={e => setCfg(c => ({ ...c, lng: e.target.value }))} placeholder="111.5239" />
              </label>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(2, minmax(0,1fr))', gap: 10 }}>
              <label style={{ display:'grid', gap: 6 }}>
                <span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700 }}>Warna Aksen</span>
                <input className="input" type="color" value={cfg.color} onChange={e => setCfg(c => ({ ...c, color: e.target.value }))} style={{ padding: 6, height: 44 }} />
              </label>
              <label style={{ display:'grid', gap: 6 }}>
                <span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700 }}>Tipe Watermark</span>
                <CustomSelect value={cfg.type} onChange={(v) => setCfg(c => ({ ...c, type: v as WmType }))} options={[{ value:'default', label:'Default (Lengkap)' }, { value:'simple', label:'Simple' }]} />
              </label>
            </div>

            <div style={{ display:'grid', gridTemplateColumns:'repeat(2, minmax(0,1fr))', gap: 10 }}>
              <label style={{ display:'grid', gap: 6 }}>
                <span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700 }}>Ukuran Judul ({cfg.fontTitle.toFixed(2)}x)</span>
                <input type="range" min={0.7} max={1.6} step={0.05} value={cfg.fontTitle} onChange={e => setCfg(c => ({ ...c, fontTitle: Number(e.target.value) }))} />
              </label>
              <label style={{ display:'grid', gap: 6 }}>
                <span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700 }}>Ukuran Teks ({cfg.fontBody.toFixed(2)}x)</span>
                <input type="range" min={0.7} max={1.6} step={0.05} value={cfg.fontBody} onChange={e => setCfg(c => ({ ...c, fontBody: Number(e.target.value) }))} />
              </label>
            </div>

            <div style={{ display:'flex', gap: 8, flexWrap:'wrap' }}>
              {[
                ['showSubtitle','Info'],
                ['showDate','Tanggal/Jam'],
                ['showAddress','Alamat'],
                ['showCoords','Koordinat'],
              ].map(([k,label]) => {
                const key = k as keyof WmConfig;
                const on = Boolean(cfg[key]);
                return <button key={k} className={`chip ${on ? '' : ''}`} onClick={() => setCfg(c => ({ ...c, [key]: !Boolean(c[key]) } as WmConfig))} style={{ cursor:'pointer', borderColor: on ? 'color-mix(in srgb, var(--accent) 40%, transparent)' : undefined, color: on ? 'var(--accent)' : 'var(--muted)' }}>{on ? '✓ ' : ''}{label}</button>;
              })}
            </div>

            <div style={{ display:'flex', gap: 8, flexWrap:'wrap', alignItems:'center' }}>
              <label className="btn-ghost" style={{ padding:'8px 10px', display:'inline-flex', alignItems:'center', gap: 6, cursor:'pointer' }}>
                <ImageIcon size={14}/> Ganti Logo
                <input type="file" accept="image/*" style={{ display:'none' }} onChange={e => onPickLogo(e.target.files?.[0])} />
              </label>
              <button className="btn-ghost" onClick={() => setCfg(c => ({ ...c, logoDataUrl: '' }))} style={{ padding:'8px 10px', display:'inline-flex', alignItems:'center', gap: 6 }}><Trash2 size={14}/> Logo Default</button>
              <button className="btn-ghost" onClick={() => setCfg(defaultConfig)} style={{ padding:'8px 10px', display:'inline-flex', alignItems:'center', gap: 6 }}><Type size={14}/> Reset Default</button>
            </div>

            <div className="card-soft" style={{ padding: 12, display: 'grid', gap: 10 }}>
              <div style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--text)' }}>Preset Watermark</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input className="input" style={{ flex: '1 1 180px' }} value={presetName} onChange={(e) => setPresetName(e.target.value)} placeholder="Nama preset (mis. Patroli Malam)" />
                <button className="btn-primary" onClick={savePreset} style={{ padding: '9px 14px' }}>Simpan Preset</button>
              </div>
              {presets.length === 0 ? (
                <div style={{ fontSize: 12, color: 'var(--muted)' }}>Belum ada preset. Simpan konfigurasi watermark yang sering dipakai.</div>
              ) : (
                <div style={{ display: 'grid', gap: 8 }}>
                  {presets.map((p) => (
                    <div key={p.id} style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', padding: '8px 10px', borderRadius: 10, border: '1px solid var(--border-subtle)', background: 'rgba(255,255,255,0.02)' }}>
                      <button className="btn-ghost" onClick={() => applyPreset(p)} style={{ padding: '6px 10px', fontSize: 12, textAlign: 'left' }}>{p.name}</button>
                      <button className="btn-ghost" onClick={() => deletePreset(p.id)} style={{ padding: '6px 8px', fontSize: 11, color: 'var(--bad)' }}><Trash2 size={13}/> Hapus</button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>Koordinat saat ini: <span style={{ color:'var(--text)', fontFamily:'ui-monospace, monospace' }}>{coordText}</span></div>
          </div>
        </SectionCard>
      </div>

      <SectionCard title="Hasil Foto" icon={<ImageIcon size={16} color="var(--accent)" />} right={captured ? <button className="btn-ghost" onClick={download} style={{ padding:'8px 10px', display:'inline-flex', alignItems:'center', gap: 6 }}><Download size={14}/> Download</button> : undefined}>
        {captured ? (
          <div style={{ display:'grid', gap: 10 }}>
            <img src={captured} alt="Hasil kamera watermark" style={{ width:'100%', borderRadius: 14, border:'1px solid var(--border-subtle)', display:'block' }} />
            <div style={{ display:'flex', gap: 8, flexWrap:'wrap' }}>
              <button className="btn-primary" onClick={download} style={{ display:'inline-flex', alignItems:'center', gap: 8 }}><Download size={16}/> Simpan / Download Foto</button>
              <button className="btn-ghost" onClick={() => setCaptured('')} style={{ display:'inline-flex', alignItems:'center', gap: 8 }}>Hapus Preview</button>
            </div>
          </div>
        ) : (
          <div style={{ padding: 18, border:'1px dashed var(--border)', borderRadius: 14, color:'var(--muted)', fontSize: 13, lineHeight: 1.7 }}>
            Belum ada foto. Nyalakan kamera lalu klik <b>Ambil Foto + Watermark</b>.
          </div>
        )}
      </SectionCard>
    </div>
  );
}
