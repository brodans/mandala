import { lookupVendor } from './oui';
export interface MacAnalysis {
  valid: boolean;
  normalized: string;
  oui: string;
  vendor: string;
  formats: {
    colon: string;
    dash: string;
    cisco: string;
    bare: string;
  };
  isMulticast: boolean;
  isLocallyAdministered: boolean;
  note: string;
}


export function analyzeMac(input: string): MacAnalysis {
  const bare = input.replace(/[^0-9a-fA-F]/g, '').toUpperCase();
  if (bare.length < 6 || bare.length > 12) {
    return {
      valid: false, normalized: '', oui: '', vendor: 'Format tidak valid',
      formats: { colon: '', dash: '', cisco: '', bare: '' },
      isMulticast: false, isLocallyAdministered: false,
      note: 'Masukkan minimal 6 karakter hex (OUI) atau 12 karakter hex (MAC penuh).',
    };
  }
  const padded = bare.padEnd(12, '0');
  const pairs = padded.match(/.{1,2}/g) || [];
  const colon = pairs.join(':');
  const dash = pairs.join('-');
  const cisco = (padded.match(/.{1,4}/g) || []).join('.');
  const oui = pairs.slice(0, 3).join(':');
  const firstByte = parseInt(pairs[0] || '00', 16);
  const isMulticast = (firstByte & 0x01) === 1;
  const isLocallyAdministered = (firstByte & 0x02) === 2;
  const vendor = isLocallyAdministered
    ? 'Acak / Locally Administered (Private Wi-Fi MAC)'
    : (lookupVendor(oui) || 'Vendor tidak ada di database lokal');
  const note = isLocallyAdministered
    ? 'Bit U/L aktif: umumnya digunakan oleh fitur Random/Private MAC Address pada Android 10+ dan iOS 14+.'
    : isMulticast
      ? 'Bit I/G aktif: alamat multicast/broadcast, bukan perangkat unicast tunggal.'
      : 'Alamat unicast global standar pabrik (IEEE OUI).';

  return {
    valid: true,
    normalized: colon,
    oui,
    vendor,
    formats: { colon, dash, cisco, bare: padded },
    isMulticast,
    isLocallyAdministered,
    note,
  };
}
