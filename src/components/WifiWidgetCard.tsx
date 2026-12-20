import { useState } from 'react';
import { LayoutGrid, RefreshCw, RotateCcw, Save } from 'lucide-react';
import { SectionCard, Chip } from './ui';
import CustomSelect from './CustomSelect';
import * as bridge from '../lib/bridge';
import { showAlert } from '../lib/uiDialog';
import {
  WIFI_WIDGET_REFRESH_OPTIONS,
  defaultWifiWidgetConfig,
  normalizeWifiWidgetConfig,
  refreshLabel,
  type WifiWidgetConfig,
} from '../lib/wifiWidget';

const fieldToggles: Array<{ key: keyof WifiWidgetConfig; label: string; hint: string }> = [
  { key: 'showTitle', label: 'Judul', hint: 'Tampilkan judul widget' },
  { key: 'showStatus', label: 'Status', hint: 'CONNECTED / OFF / DISCONNECTED' },
  { key: 'showSignal', label: 'Sinyal/Info', hint: 'RSSI dBm / tipe jaringan' },
  { key: 'showIp', label: 'Alamat IP', hint: 'IP lokal jaringan aktif' },
  { key: 'showExtra', label: 'Baris detail', hint: 'Wadah informasi tambahan' },
  { key: 'showBand', label: 'Band', hint: 'Band Wi-Fi (2.4 / 5 / 6 GHz)' },
  { key: 'showChannel', label: 'Channel', hint: 'Channel Wi-Fi' },
  { key: 'showLinkSpeed', label: 'Link speed', hint: 'Kecepatan link Wi-Fi' },
  { key: 'showSecurity', label: 'Keamanan', hint: 'Keamanan Wi-Fi' },
  { key: 'showBssid', label: 'BSSID', hint: 'MAC access point (Wi-Fi)' },
  { key: 'showUpdated', label: 'Waktu update', hint: 'Jam pembaruan terakhir' },
  { key: 'showButtons', label: 'Tombol aksi', hint: 'Tombol Pengaturan & Refresh' },
];

export default function WifiWidgetCard() {
  const [config, setConfig] = useState<WifiWidgetConfig>(() => bridge.getWifiWidgetConfig());
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const native = bridge.isNativeAndroid();
  const dirty = JSON.stringify(config) !== JSON.stringify(bridge.getWifiWidgetConfig());

  const patch = (p: Partial<WifiWidgetConfig>) => setConfig((prev) => normalizeWifiWidgetConfig({ ...prev, ...p }));

  const save = () => {
    const normalized = normalizeWifiWidgetConfig(config);
    const ok = bridge.setWifiWidgetConfig(normalized);
    setConfig(normalized);
    if (ok) {
      setSavedAt(Date.now());
      showAlert(
        native
          ? 'Konfigurasi widget jaringan disimpan ke SharedPreferences Android dan widget langsung diperbarui.'
          : 'Konfigurasi tersimpan di penyimpanan lokal preview. Widget native aktif saat aplikasi berjalan di Android.',
        { title: 'Widget Jaringan' },
      );
    } else {
      showAlert('Gagal menyimpan konfigurasi widget ke Android.', { title: 'Widget Jaringan' });
    }
  };

  const refreshNow = () => {
    if (bridge.refreshWifiWidget()) {
      showAlert('Widget jaringan diperbarui.', { title: 'Widget Jaringan' });
    } else {
      showAlert('Refresh widget hanya tersedia di aplikasi Android native.', { title: 'Widget Jaringan' });
    }
  };

  const reset = () => {
    setConfig({ ...defaultWifiWidgetConfig });
    setSavedAt(null);
  };

  const extraCount = [config.showBand, config.showChannel, config.showLinkSpeed, config.showSecurity, config.showBssid, config.showUpdated].filter(Boolean).length;

  return (
    <SectionCard
      title="Widget Jaringan Layar Utama"
      icon={<LayoutGrid size={16} color="var(--accent)" />}
      right={
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <Chip tone={native ? 'var(--good)' : 'var(--muted)'}>{native ? 'Android native' : 'Preview'}</Chip>
          <Chip tone="var(--accent)">{refreshLabel(config.refreshMin)}</Chip>
        </div>
      }
    >
      <div style={{ display: 'grid', gap: 12 }}>
        <div className="wifi-widget-preview-wrap">
          <div className="wifi-widget-preview-label">PRATINJAU TAMPILAN · BUKAN DATA LIVE</div>
          <div className="wifi-widget-preview">
            {config.showTitle && <div className="wifi-widget-preview-title">{config.title}</div>}
            {config.showStatus && <span className="wifi-widget-preview-status">PREVIEW</span>}
            <div className="wifi-widget-preview-network">
              <span className="wifi-widget-preview-signal"><span aria-hidden="true">◉</span> {config.showSignal ? 'Nama jaringan' : '••••••••'}</span>
              {config.showSignal && <span className="wifi-widget-preview-db">— dBm</span>}
            </div>
            {config.showIp && <div className="wifi-widget-preview-meta">IP lokal jaringan</div>}
            {config.showExtra && (
              <div className="wifi-widget-preview-meta">
                {[config.showBand && 'Band', config.showChannel && 'Channel', config.showLinkSpeed && 'Link', config.showSecurity && 'Keamanan', config.showBssid && 'BSSID', config.showUpdated && 'Update']
                  .filter(Boolean)
                  .join('  ·  ') || 'Detail tambahan disembunyikan'}
              </div>
            )}
            {config.showButtons && (
              <div className="wifi-widget-preview-actions">
                <span>Pengaturan</span>
                <span>Refresh</span>
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: 10, alignItems: 'end' }}>
          <label style={{ display: 'grid', gap: 5 }}>
            <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700 }}>Judul Widget (maks 40 karakter)</span>
            <input
              className="input"
              value={config.title}
              maxLength={40}
              onChange={(e) => patch({ title: e.target.value })}
              placeholder="Mandala Jaringan"
            />
          </label>
          <label style={{ display: 'grid', gap: 5 }}>
            <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700 }}>Interval Refresh Otomatis</span>
            <CustomSelect
              value={String(config.refreshMin)}
              onChange={(v) => patch({ refreshMin: Number(v) })}
              options={WIFI_WIDGET_REFRESH_OPTIONS.map((m) => ({ value: String(m), label: refreshLabel(m) }))}
            />
          </label>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 150px), 1fr))', gap: 8 }}>
          {fieldToggles.map((f) => {
            const active = Boolean(config[f.key]);
            const disabled = !config.showExtra && f.key !== 'showExtra' && f.key !== 'showTitle' && f.key !== 'showStatus' && f.key !== 'showSignal' && f.key !== 'showIp' && f.key !== 'showButtons';
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => patch({ [f.key]: !active } as Partial<WifiWidgetConfig>)}
                disabled={disabled}
                className="card-soft"
                style={{
                  padding: '9px 10px', textAlign: 'left', cursor: disabled ? 'not-allowed' : 'pointer',
                  opacity: disabled ? 0.45 : 1,
                  border: `1px solid ${active ? 'color-mix(in srgb, var(--accent) 45%, transparent)' : 'var(--border-subtle)'}`,
                  display: 'grid', gap: 3,
                }}
                title={f.hint}
              >
                <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--text)' }}>{f.label}</span>
                  <span style={{ fontSize: 10, fontWeight: 800, color: active ? 'var(--accent)' : 'var(--muted)' }}>{active ? 'ON' : 'OFF'}</span>
                </span>
                <span style={{ fontSize: 10.5, color: 'var(--muted)', lineHeight: 1.4 }}>{f.hint}</span>
              </button>
            );
          })}
        </div>

        <div className="card-soft" style={{ padding: 10, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ fontSize: 11.5, color: 'var(--muted)', lineHeight: 1.5 }}>
            Pratinjau: <b style={{ color: 'var(--text)' }}>{config.showTitle ? config.title : '(tanpa judul)'}</b>
            {' • '}{config.showStatus ? 'status' : 'tanpa status'}
            {' • '}{config.showSignal ? 'sinyal' : 'tanpa sinyal'}
            {' • '}{config.showIp ? 'IP' : 'tanpa IP'}
            {' • '}{config.showExtra ? `${extraCount} detail` : 'tanpa detail'}
            {' • '}{config.showButtons ? 'tombol' : 'tanpa tombol'}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button className="btn-ghost" onClick={refreshNow} style={{ padding: '7px 10px', display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
              <RefreshCw size={13} /> Refresh Sekarang
            </button>
            <button className="btn-ghost" onClick={reset} style={{ padding: '7px 10px', display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
              <RotateCcw size={13} /> Default
            </button>
            <button className={dirty ? 'btn-primary' : 'btn-ghost'} onClick={save} style={{ padding: '7px 12px', display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
              <Save size={13} /> Simpan &amp; Terapkan
            </button>
          </div>
        </div>

        {savedAt != null && (
          <div style={{ fontSize: 11, color: 'var(--good)' }}>Tersimpan {new Date(savedAt).toLocaleTimeString('id-ID')}.</div>
        )}

      </div>
    </SectionCard>
  );
}
