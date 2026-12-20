import { showAlert } from '../lib/uiDialog';
import { useEffect, useState } from 'react';
import type { RedialerState } from '../types';
import { store, KEYS } from '../lib/storage';
import { useInterval } from './useInterval';
import * as bridge from '../lib/bridge';

export function useRedialer() {
  const [number, setNumber] = useState(() => store.get(KEYS.redialNumber, ''));
  const [delay, setDelay] = useState<number>(() => store.get(KEYS.redialDelay, 5));
  const [ring, setRing] = useState<number>(() => store.get(KEYS.redialRing, 15));
  const [maxRetries, setMaxRetries] = useState<number>(() => store.get(KEYS.redialMax, 100));
  const [status, setStatus] = useState<RedialerState['status']>('IDLE');
  const [callCount, setCallCount] = useState(0);
  const [countdown, setCountdown] = useState(0);

  useEffect(() => { store.set(KEYS.redialNumber, number); }, [number]);
  useEffect(() => { store.set(KEYS.redialDelay, delay); }, [delay]);
  useEffect(() => { store.set(KEYS.redialRing, ring); }, [ring]);
  useEffect(() => { store.set(KEYS.redialMax, maxRetries); }, [maxRetries]);

  useInterval(() => {
    const s = bridge.getRedialerState();
    if (s) {
      setStatus((s.state || s.status || 'IDLE') as RedialerState['status']);
      setCallCount(s.callCount || 0);
      setCountdown(s.countdown || 0);
    }
  }, 1000, status !== 'IDLE' && status !== 'STOPPED');

  const start = () => {
    if (!number.trim()) { showAlert('Masukkan nomor tujuan dulu.', { title: 'Nomor Kosong' }); return; }
    if (!bridge.isNativeAndroid()) {
      showAlert('Auto redial hanya tersedia di aplikasi Android. Tidak ada panggilan yang dimulai.', { title: 'Android Diperlukan' });
      return;
    }
    if (bridge.isNativeAndroid()) {
      const hasCall = (bridge as any).hasPermission?.('android.permission.CALL_PHONE');
      const hasState = (bridge as any).hasPermission?.('android.permission.READ_PHONE_STATE');
      if (hasCall === false || hasState === false) {
        try { bridge.requestPhonePermission(); bridge.requestNotificationPermission(); } catch {}
        showAlert('Izin telepon belum diberikan. Izinkan CALL_PHONE dan READ_PHONE_STATE lalu tekan Mulai lagi.', { title: 'Izin Diperlukan' });
        return;
      }
    }
    if (!bridge.startRedialer(number.trim(), delay, ring, maxRetries)) {
      showAlert('Layanan auto redial tidak tersedia pada build ini. Tidak ada panggilan yang dimulai.', { title: 'Layanan Tidak Tersedia' });
      return;
    }
    setStatus('CALLING');
    setCallCount(1);
  };

  const stop = () => {
    bridge.stopRedialer();
    setStatus('STOPPED');
    setCountdown(0);
  };

  const running = status === 'CALLING' || status === 'WAITING_TO_REDIAL' || status === 'PAUSED';

  return {
    number, setNumber,
    delay, setDelay,
    ring, setRing,
    maxRetries, setMaxRetries,
    status, callCount, countdown,
    running, start, stop,
  };
}
