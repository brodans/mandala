export interface CarrierEntry {
  mcc: string;
  mnc: string;
  country: string;
  brand: string;
  operator: string;
  apn: string;
  lteBands: string[];
  nrBands?: string[];
  volte: boolean;
  notes?: string;
}

export const CARRIER_DIRECTORY: CarrierEntry[] = [
  // Indonesia (MCC 510)
  {
    mcc: '510', mnc: '10', country: 'Indonesia', brand: 'Telkomsel / by.U',
    operator: 'PT Telekomunikasi Selular', apn: 'internet',
    lteBands: ['B1', 'B3', 'B8', 'B40'], nrBands: ['n40'], volte: true,
    notes: 'Jangkauan terluas nasional; mendukung 5G komersial di n40 (2300 MHz).',
  },
  {
    mcc: '510', mnc: '01', country: 'Indonesia', brand: 'Indosat / IM3',
    operator: 'PT Indosat Ooredoo Hutchison Tbk', apn: 'indosatgprs',
    lteBands: ['B1', 'B3', 'B8'], nrBands: ['n3', 'n1'], volte: true,
    notes: 'Jaringan gabungan pasca merger Indosat & Tri.',
  },
  {
    mcc: '510', mnc: '21', country: 'Indonesia', brand: 'IM3 (Legacy)',
    operator: 'PT Indosat Ooredoo Hutchison Tbk', apn: 'indosatgprs',
    lteBands: ['B1', 'B3', 'B8'], nrBands: ['n3'], volte: true,
    notes: 'MNC legacy untuk pelanggan IM3 lama.',
  },
  {
    mcc: '510', mnc: '89', country: 'Indonesia', brand: 'Tri (3)',
    operator: 'PT Indosat Ooredoo Hutchison Tbk', apn: '3gprs',
    lteBands: ['B1', 'B3'], nrBands: ['n3'], volte: true,
    notes: 'Terintegrasi dengan ekosistem jaringan Indosat Ooredoo Hutchison.',
  },
  {
    mcc: '510', mnc: '11', country: 'Indonesia', brand: 'XL Axiata',
    operator: 'PT XL Axiata Tbk', apn: 'internet',
    lteBands: ['B1', 'B3', 'B8'], nrBands: ['n1', 'n3'], volte: true,
    notes: 'Mendukung 5G DSS di kota besar & VoLTE.',
  },
  {
    mcc: '510', mnc: '08', country: 'Indonesia', brand: 'AXIS',
    operator: 'PT XL Axiata Tbk', apn: 'axis',
    lteBands: ['B1', 'B3', 'B8'], nrBands: ['n1', 'n3'], volte: true,
    notes: 'Sub-brand XL Axiata dengan infrastruktur berbagi.',
  },
  {
    mcc: '510', mnc: '09', country: 'Indonesia', brand: 'Smartfren',
    operator: 'PT Smartfren Telecom Tbk', apn: 'smartfren4g',
    lteBands: ['B5', 'B40'], nrBands: [], volte: true,
    notes: 'Full 4G LTE/VoLTE dengan kombinasi low-band B5 & TDD B40.',
  },
  {
    mcc: '510', mnc: '28', country: 'Indonesia', brand: 'Smartfren (Legacy)',
    operator: 'PT Smartfren Telecom Tbk', apn: 'smartfren4g',
    lteBands: ['B5', 'B40'], nrBands: [], volte: true,
    notes: 'MNC Smartfren untuk area tertentu.',
  },
  // Singapore (MCC 525)
  {
    mcc: '525', mnc: '01', country: 'Singapore', brand: 'Singtel',
    operator: 'Singapore Telecommunications Ltd', apn: 'e-ideas',
    lteBands: ['B1', 'B3', 'B7', 'B8'], nrBands: ['n1', 'n78', 'n257'], volte: true,
  },
  {
    mcc: '525', mnc: '03', country: 'Singapore', brand: 'M1',
    operator: 'M1 Limited', apn: 'sunsurf',
    lteBands: ['B1', 'B3', 'B7', 'B8'], nrBands: ['n78'], volte: true,
  },
  {
    mcc: '525', mnc: '05', country: 'Singapore', brand: 'StarHub',
    operator: 'StarHub Mobile Pte Ltd', apn: 'shwap',
    lteBands: ['B1', 'B3', 'B7', 'B8'], nrBands: ['n78'], volte: true,
  },
  // Malaysia (MCC 502)
  {
    mcc: '502', mnc: '12', country: 'Malaysia', brand: 'Maxis',
    operator: 'Maxis Broadband Sdn Bhd', apn: 'unet',
    lteBands: ['B1', 'B3', 'B7', 'B8', 'B40'], nrBands: ['n28', 'n78'], volte: true,
  },
  {
    mcc: '502', mnc: '16', country: 'Malaysia', brand: 'DiGi',
    operator: 'CelcomDigi Berhad', apn: 'diginet',
    lteBands: ['B1', 'B3', 'B7', 'B8'], nrBands: ['n28', 'n78'], volte: true,
  },
  {
    mcc: '502', mnc: '19', country: 'Malaysia', brand: 'Celcom',
    operator: 'CelcomDigi Berhad', apn: 'celcom3g',
    lteBands: ['B1', 'B3', 'B7', 'B8'], nrBands: ['n28', 'n78'], volte: true,
  },
  {
    mcc: '502', mnc: '18', country: 'Malaysia', brand: 'U Mobile',
    operator: 'U Mobile Sdn Bhd', apn: 'my3g',
    lteBands: ['B1', 'B3', 'B7', 'B8'], nrBands: ['n78'], volte: true,
  },
  // Thailand (MCC 520)
  {
    mcc: '520', mnc: '03', country: 'Thailand', brand: 'AIS',
    operator: 'Advanced Info Service', apn: 'internet',
    lteBands: ['B1', 'B3', 'B8', 'B41'], nrBands: ['n28', 'n41', 'n258'], volte: true,
  },
  {
    mcc: '520', mnc: '04', country: 'Thailand', brand: 'TrueMove H',
    operator: 'True Corporation', apn: 'internet',
    lteBands: ['B1', 'B3', 'B8', 'B40'], nrBands: ['n28', 'n41', 'n258'], volte: true,
  },
  // Global References
  {
    mcc: '310', mnc: '410', country: 'USA', brand: 'AT&T',
    operator: 'AT&T Mobility', apn: 'nxtgenphone',
    lteBands: ['B2', 'B4', 'B5', 'B12', 'B14', 'B30', 'B66'], nrBands: ['n5', 'n77', 'n260'], volte: true,
  },
  {
    mcc: '310', mnc: '260', country: 'USA', brand: 'T-Mobile US',
    operator: 'T-Mobile USA Inc.', apn: 'fast.t-mobile.com',
    lteBands: ['B2', 'B4', 'B12', 'B41', 'B66', 'B71'], nrBands: ['n41', 'n71', 'n258'], volte: true,
  },
  {
    mcc: '311', mnc: '480', country: 'USA', brand: 'Verizon',
    operator: 'Verizon Wireless', apn: 'vzwinternet',
    lteBands: ['B2', 'B4', 'B5', 'B13', 'B48', 'B66'], nrBands: ['n2', 'n5', 'n77', 'n261'], volte: true,
  },
  {
    mcc: '234', mnc: '15', country: 'United Kingdom', brand: 'Vodafone UK',
    operator: 'Vodafone Limited', apn: 'wap.vodafone.co.uk',
    lteBands: ['B1', 'B3', 'B7', 'B8', 'B20', 'B32'], nrBands: ['n1', 'n8', 'n78'], volte: true,
  },
  {
    mcc: '440', mnc: '10', country: 'Japan', brand: 'NTT Docomo',
    operator: 'NTT DOCOMO Inc.', apn: 'spmode.ne.jp',
    lteBands: ['B1', 'B3', 'B19', 'B21', 'B28', 'B42'], nrBands: ['n78', 'n79', 'n257'], volte: true,
  },
];

export function lookupCarrier(mcc: string, mnc: string): CarrierEntry | null {
  const m1 = mcc.trim();
  const m2 = mnc.trim().padStart(2, '0');
  return CARRIER_DIRECTORY.find((c) => c.mcc === m1 && (c.mnc === mnc.trim() || c.mnc === m2)) || null;
}

export function searchCarriers(query: string, countryFilter = 'All'): CarrierEntry[] {
  const q = query.trim().toLowerCase();
  return CARRIER_DIRECTORY.filter((c) => {
    if (countryFilter !== 'All' && c.country !== countryFilter) return false;
    if (!q) return true;
    return (
      c.brand.toLowerCase().includes(q) ||
      c.operator.toLowerCase().includes(q) ||
      c.country.toLowerCase().includes(q) ||
      `${c.mcc}-${c.mnc}`.includes(q) ||
      c.apn.toLowerCase().includes(q)
    );
  });
}

export const CARRIER_COUNTRIES = ['All', ...Array.from(new Set(CARRIER_DIRECTORY.map((c) => c.country)))];
