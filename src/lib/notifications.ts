import { isTauri } from './bridge';

let permissionGranted: boolean | null = null;

async function ensurePermission(): Promise<boolean> {
  if (permissionGranted === true) return true;
  try {
    if (isTauri()) {
      const { isPermissionGranted, requestPermission } = await import('@tauri-apps/plugin-notification');
      let granted = await isPermissionGranted();
      if (!granted) {
        const res = await requestPermission();
        granted = res === 'granted';
      }
      permissionGranted = granted;
      return granted;
    }
    if (typeof Notification !== 'undefined') {
      if (Notification.permission === 'granted') { permissionGranted = true; return true; }
      if (Notification.permission === 'denied') { permissionGranted = false; return false; }
      const res = await Notification.requestPermission();
      permissionGranted = res === 'granted';
      return permissionGranted;
    }
  } catch {
    // ignore
  }
  permissionGranted = false;
  return false;
}

export async function notify(title: string, body: string, extra?: { tag?: string }) {
  try {
    const ok = await ensurePermission();
    if (!ok) return false;
    if (isTauri()) {
      const { sendNotification } = await import('@tauri-apps/plugin-notification');
      sendNotification({ title, body });
      return true;
    }
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification(title, { body, tag: extra?.tag, icon: '/mandala.png' });
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}

export async function notifyMockLocationStarted(label: string) {
  return notify('Mock Location Aktif', `Simulasi lokasi berjalan: ${label}`);
}

export async function notifyMockLocationStopped() {
  return notify('Mock Location Dihentikan', 'Simulasi lokasi telah dihentikan.');
}

export async function notifySpeedTestDone(downloadMbps: number, uploadMbps: number, pingMs: number) {
  return notify('Speed Test Selesai', `↓ ${downloadMbps.toFixed(2)} Mbps • ↑ ${uploadMbps.toFixed(2)} Mbps • Ping ${pingMs.toFixed(0)} ms`);
}
