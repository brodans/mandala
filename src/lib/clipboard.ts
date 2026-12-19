import { showToast } from './toast';

export async function copyToClipboard(text: string, successLabel = 'Disalin ke clipboard'): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      showToast(successLabel, 'success');
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    if (ok) {
      showToast(successLabel, 'success');
      return true;
    }
  } catch {
    // ignore
  }
  showToast('Gagal menyalin teks', 'error');
  return false;
}
