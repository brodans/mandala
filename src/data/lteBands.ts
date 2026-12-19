export type DuplexMode = 'FDD' | 'TDD' | 'SDL' | 'SUL';
export type RadioGen = '4G LTE' | '5G NR';

export interface CellularBand {
  id: string;
  band: string;
  gen: RadioGen;
  name: string;
  duplex: DuplexMode;
  uplinkMhz: string;
  downlinkMhz: string;
  bandwidths: string[];
  arfcnMin: number;
  arfcnMax: number;
  dlLowMhz: number;
  dlHighMhz: number;
  regions: string[];
  indonesiaOperators?: string[];
  notes: string;
}

export const LTE_BANDS: CellularBand[] = [
  {
    id: 'lte-b1', band: 'B1', gen: '4G LTE', name: 'IMT', duplex: 'FDD',
    uplinkMhz: '1920 – 1980', downlinkMhz: '2110 – 2170',
    bandwidths: ['5', '10', '15', '20'], arfcnMin: 0, arfcnMax: 599,
    dlLowMhz: 2110, dlHighMhz: 2170, regions: ['Asia', 'Europe', 'Global'],
    indonesiaOperators: ['Telkomsel', 'Indosat Ooredoo Hutchison', 'XL Axiata', '3 (Tri)'],
    notes: 'Band utama kapasitas & kecepatan di area perkotaan Indonesia.',
  },
  {
    id: 'lte-b2', band: 'B2', gen: '4G LTE', name: 'PCS', duplex: 'FDD',
    uplinkMhz: '1850 – 1910', downlinkMhz: '1930 – 1990',
    bandwidths: ['1.4', '3', '5', '10', '15', '20'], arfcnMin: 600, arfcnMax: 1199,
    dlLowMhz: 1930, dlHighMhz: 1990, regions: ['Americas'],
    notes: 'Banyak digunakan di Amerika Utara dan Amerika Latin.',
  },
  {
    id: 'lte-b3', band: 'B3', gen: '4G LTE', name: 'DCS', duplex: 'FDD',
    uplinkMhz: '1710 – 1785', downlinkMhz: '1805 – 1880',
    bandwidths: ['1.4', '3', '5', '10', '15', '20'], arfcnMin: 1200, arfcnMax: 1949,
    dlLowMhz: 1805, dlHighMhz: 1880, regions: ['Asia', 'Europe', 'Global'],
    indonesiaOperators: ['Telkomsel', 'Indosat Ooredoo Hutchison', 'XL Axiata', 'Axis', '3 (Tri)'],
    notes: 'Band tulang punggung 4G LTE terpopuler di Indonesia dengan cakupan sangat luas.',
  },
  {
    id: 'lte-b4', band: 'B4', gen: '4G LTE', name: 'AWS-1', duplex: 'FDD',
    uplinkMhz: '1710 – 1755', downlinkMhz: '2110 – 2155',
    bandwidths: ['1.4', '3', '5', '10', '15', '20'], arfcnMin: 1950, arfcnMax: 2399,
    dlLowMhz: 2110, dlHighMhz: 2155, regions: ['Americas'],
    notes: 'Spektrum utama operator AS & Kanada.',
  },
  {
    id: 'lte-b5', band: 'B5', gen: '4G LTE', name: 'CLR', duplex: 'FDD',
    uplinkMhz: '824 – 849', downlinkMhz: '869 – 894',
    bandwidths: ['1.4', '3', '5', '10'], arfcnMin: 2400, arfcnMax: 2649,
    dlLowMhz: 869, dlHighMhz: 894, regions: ['Asia', 'Americas', 'Oceania'],
    indonesiaOperators: ['Smartfren', 'XL Axiata (terbatas)'],
    notes: 'Band rendah (low-band) dengan penetrasi dalam gedung & jarak jangkau sangat baik.',
  },
  {
    id: 'lte-b7', band: 'B7', gen: '4G LTE', name: 'IMT-E', duplex: 'FDD',
    uplinkMhz: '2500 – 2570', downlinkMhz: '2620 – 2690',
    bandwidths: ['5', '10', '15', '20'], arfcnMin: 2750, arfcnMax: 3449,
    dlLowMhz: 2620, dlHighMhz: 2690, regions: ['Europe', 'Asia', 'Americas'],
    notes: 'High-band kapasitas tinggi untuk hotspot perkotaan.',
  },
  {
    id: 'lte-b8', band: 'B8', gen: '4G LTE', name: 'E-GSM', duplex: 'FDD',
    uplinkMhz: '880 – 915', downlinkMhz: '925 – 960',
    bandwidths: ['1.4', '3', '5', '10'], arfcnMin: 3450, arfcnMax: 3799,
    dlLowMhz: 925, dlHighMhz: 960, regions: ['Asia', 'Europe', 'Global'],
    indonesiaOperators: ['Telkomsel', 'Indosat Ooredoo Hutchison', 'XL Axiata'],
    notes: 'Band 900 MHz andalan untuk rural, pinggiran kota, dan sinyal kuat di dalam ruangan.',
  },
  {
    id: 'lte-b12', band: 'B12', gen: '4G LTE', name: 'Lower SMH', duplex: 'FDD',
    uplinkMhz: '699 – 716', downlinkMhz: '729 – 746',
    bandwidths: ['1.4', '3', '5', '10'], arfcnMin: 5010, arfcnMax: 5179,
    dlLowMhz: 729, dlHighMhz: 746, regions: ['Americas'],
    notes: 'Low-band 700 MHz Amerika Utara untuk jangkauan luas.',
  },
  {
    id: 'lte-b13', band: 'B13', gen: '4G LTE', name: 'Upper SMH', duplex: 'FDD',
    uplinkMhz: '777 – 787', downlinkMhz: '746 – 756',
    bandwidths: ['5', '10'], arfcnMin: 5180, arfcnMax: 5279,
    dlLowMhz: 746, dlHighMhz: 756, regions: ['Americas'],
    notes: 'Band publik & Verizon 700 MHz.',
  },
  {
    id: 'lte-b17', band: 'B17', gen: '4G LTE', name: 'Lower SMH B/C', duplex: 'FDD',
    uplinkMhz: '704 – 716', downlinkMhz: '734 – 746',
    bandwidths: ['5', '10'], arfcnMin: 5730, arfcnMax: 5849,
    dlLowMhz: 734, dlHighMhz: 746, regions: ['Americas'],
    notes: 'Subset dari Band 12 untuk interoperabilitas.',
  },
  {
    id: 'lte-b18', band: 'B18', gen: '4G LTE', name: 'Lower 800', duplex: 'FDD',
    uplinkMhz: '815 – 830', downlinkMhz: '860 – 875',
    bandwidths: ['5', '10', '15'], arfcnMin: 5850, arfcnMax: 5999,
    dlLowMhz: 860, dlHighMhz: 875, regions: ['Asia (Japan)'],
    notes: 'Band cakupan utama Jepang.',
  },
  {
    id: 'lte-b19', band: 'B19', gen: '4G LTE', name: 'Upper 800', duplex: 'FDD',
    uplinkMhz: '830 – 845', downlinkMhz: '875 – 890',
    bandwidths: ['5', '10', '15'], arfcnMin: 6000, arfcnMax: 6149,
    dlLowMhz: 875, dlHighMhz: 890, regions: ['Asia (Japan)'],
    notes: 'Digunakan NTT Docomo di Jepang.',
  },
  {
    id: 'lte-b20', band: 'B20', gen: '4G LTE', name: 'Digital Dividend', duplex: 'FDD',
    uplinkMhz: '832 – 862', downlinkMhz: '791 – 821',
    bandwidths: ['5', '10', '15', '20'], arfcnMin: 6150, arfcnMax: 6449,
    dlLowMhz: 791, dlHighMhz: 821, regions: ['Europe', 'EMEA'],
    notes: 'Band cakupan utama Eropa 800 MHz.',
  },
  {
    id: 'lte-b25', band: 'B25', gen: '4G LTE', name: 'Extended PCS', duplex: 'FDD',
    uplinkMhz: '1850 – 1915', downlinkMhz: '1930 – 1995',
    bandwidths: ['1.4', '3', '5', '10', '15', '20'], arfcnMin: 8040, arfcnMax: 8689,
    dlLowMhz: 1930, dlHighMhz: 1995, regions: ['Americas'],
    notes: 'Perluasan Band 2 di AS.',
  },
  {
    id: 'lte-b26', band: 'B26', gen: '4G LTE', name: 'Extended CLR', duplex: 'FDD',
    uplinkMhz: '814 – 849', downlinkMhz: '859 – 894',
    bandwidths: ['1.4', '3', '5', '10', '15'], arfcnMin: 8690, arfcnMax: 9039,
    dlLowMhz: 859, dlHighMhz: 894, regions: ['Americas', 'Asia'],
    notes: 'Superset dari Band 5 dan Band 18.',
  },
  {
    id: 'lte-b28', band: 'B28', gen: '4G LTE', name: 'APT 700', duplex: 'FDD',
    uplinkMhz: '703 – 748', downlinkMhz: '758 – 803',
    bandwidths: ['3', '5', '10', '15', '20'], arfcnMin: 9210, arfcnMax: 9659,
    dlLowMhz: 758, dlHighMhz: 803, regions: ['Asia-Pacific', 'Latin America', 'Europe'],
    indonesiaOperators: ['Alokasi Digital Dividend 700 MHz (ASO)'],
    notes: 'Sangat strategis untuk jangkauan 4G/5G rural pasca Analog Switch Off.',
  },
  {
    id: 'lte-b32', band: 'B32', gen: '4G LTE', name: 'L-Band SDL', duplex: 'SDL',
    uplinkMhz: '-', downlinkMhz: '1452 – 1496',
    bandwidths: ['5', '10', '15', '20'], arfcnMin: 9920, arfcnMax: 10359,
    dlLowMhz: 1452, dlHighMhz: 1496, regions: ['Europe'],
    notes: 'Supplemental Downlink untuk agregasi karier (CA).',
  },
  {
    id: 'lte-b34', band: 'B34', gen: '4G LTE', name: 'IMT TDD', duplex: 'TDD',
    uplinkMhz: '2010 – 2025', downlinkMhz: '2010 – 2025',
    bandwidths: ['5', '10', '15'], arfcnMin: 36200, arfcnMax: 36349,
    dlLowMhz: 2010, dlHighMhz: 2025, regions: ['Asia'],
    notes: 'TDD spektrum kecil Asia.',
  },
  {
    id: 'lte-b38', band: 'B38', gen: '4G LTE', name: 'IMT-E TDD', duplex: 'TDD',
    uplinkMhz: '2570 – 2620', downlinkMhz: '2570 – 2620',
    bandwidths: ['5', '10', '15', '20'], arfcnMin: 37750, arfcnMax: 38249,
    dlLowMhz: 2570, dlHighMhz: 2620, regions: ['Europe', 'Asia'],
    notes: 'Band TDD 2600 MHz umum di Eropa & Asia.',
  },
  {
    id: 'lte-b39', band: 'B39', gen: '4G LTE', name: 'DCS-1900 TDD', duplex: 'TDD',
    uplinkMhz: '1880 – 1920', downlinkMhz: '1880 – 1920',
    bandwidths: ['5', '10', '15', '20'], arfcnMin: 38250, arfcnMax: 38649,
    dlLowMhz: 1880, dlHighMhz: 1920, regions: ['Asia'],
    notes: 'Populer di Tiongkok & beberapa negara Asia.',
  },
  {
    id: 'lte-b40', band: 'B40', gen: '4G LTE', name: 'S-Band TDD', duplex: 'TDD',
    uplinkMhz: '2300 – 2400', downlinkMhz: '2300 – 2400',
    bandwidths: ['5', '10', '15', '20'], arfcnMin: 38650, arfcnMax: 39649,
    dlLowMhz: 2300, dlHighMhz: 2400, regions: ['Asia', 'Global'],
    indonesiaOperators: ['Telkomsel', 'Smartfren'],
    notes: 'Band TDD 2300 MHz berkecepatan tinggi di Indonesia (sering dipakai Carrier Aggregation).',
  },
  {
    id: 'lte-b41', band: 'B41', gen: '4G LTE', name: 'BRS / EBS TDD', duplex: 'TDD',
    uplinkMhz: '2496 – 2690', downlinkMhz: '2496 – 2690',
    bandwidths: ['5', '10', '15', '20'], arfcnMin: 39650, arfcnMax: 41589,
    dlLowMhz: 2496, dlHighMhz: 2690, regions: ['Asia', 'Americas'],
    notes: 'Band kapasitas besar TDD 2.5 GHz (juga digunakan untuk n41 5G).',
  },
  {
    id: 'lte-b42', band: 'B42', gen: '4G LTE', name: 'C-Band Lower', duplex: 'TDD',
    uplinkMhz: '3400 – 3600', downlinkMhz: '3400 – 3600',
    bandwidths: ['5', '10', '15', '20'], arfcnMin: 41590, arfcnMax: 43589,
    dlLowMhz: 3400, dlHighMhz: 3600, regions: ['Asia', 'Europe'],
    notes: 'C-Band 3.5 GHz untuk fixed wireless & LTE-A Pro.',
  },
  {
    id: 'lte-b43', band: 'B43', gen: '4G LTE', name: 'C-Band Upper', duplex: 'TDD',
    uplinkMhz: '3600 – 3800', downlinkMhz: '3600 – 3800',
    bandwidths: ['5', '10', '15', '20'], arfcnMin: 43590, arfcnMax: 45589,
    dlLowMhz: 3600, dlHighMhz: 3800, regions: ['Europe', 'Asia'],
    notes: 'C-Band atas 3.7 GHz.',
  },
  {
    id: 'lte-b46', band: 'B46', gen: '4G LTE', name: 'LAA Unlicensed', duplex: 'TDD',
    uplinkMhz: '-', downlinkMhz: '5150 – 5925',
    bandwidths: ['10', '20'], arfcnMin: 46790, arfcnMax: 54539,
    dlLowMhz: 5150, dlHighMhz: 5925, regions: ['Global'],
    notes: 'Licensed Assisted Access di spektrum 5 GHz tanpa lisensi.',
  },
  {
    id: 'lte-b66', band: 'B66', gen: '4G LTE', name: 'AWS-3', duplex: 'FDD',
    uplinkMhz: '1710 – 1780', downlinkMhz: '2110 – 2200',
    bandwidths: ['1.4', '3', '5', '10', '15', '20'], arfcnMin: 66436, arfcnMax: 67335,
    dlLowMhz: 2110, dlHighMhz: 2200, regions: ['Americas'],
    notes: 'Superset Band 4 yang diperluas untuk kecepatan tinggi.',
  },
  {
    id: 'lte-b71', band: 'B71', gen: '4G LTE', name: '600 MHz', duplex: 'FDD',
    uplinkMhz: '663 – 698', downlinkMhz: '617 – 652',
    bandwidths: ['5', '10', '15', '20'], arfcnMin: 68586, arfcnMax: 68935,
    dlLowMhz: 617, dlHighMhz: 652, regions: ['Americas'],
    notes: 'Ultra low-band 600 MHz untuk penetrasi & cakupan maksimum.',
  },
];

export const NR_BANDS: CellularBand[] = [
  {
    id: 'nr-n1', band: 'n1', gen: '5G NR', name: 'IMT 2100', duplex: 'FDD',
    uplinkMhz: '1920 – 1980', downlinkMhz: '2110 – 2170',
    bandwidths: ['5', '10', '15', '20', '30', '40'], arfcnMin: 422000, arfcnMax: 434000,
    dlLowMhz: 2110, dlHighMhz: 2170, regions: ['Asia', 'Europe', 'Global'],
    indonesiaOperators: ['XL Axiata (DSS / 5G)', 'Indosat Ooredoo Hutchison'],
    notes: 'Umum untuk Dynamic Spectrum Sharing (DSS) 4G/5G.',
  },
  {
    id: 'nr-n3', band: 'n3', gen: '5G NR', name: 'DCS 1800', duplex: 'FDD',
    uplinkMhz: '1710 – 1785', downlinkMhz: '1805 – 1880',
    bandwidths: ['5', '10', '15', '20', '25', '30', '40'], arfcnMin: 361000, arfcnMax: 376000,
    dlLowMhz: 1805, dlHighMhz: 1880, regions: ['Asia', 'Europe', 'Global'],
    indonesiaOperators: ['Indosat Ooredoo Hutchison', 'XL Axiata'],
    notes: 'Band 5G NSA/DSS 1800 MHz di Indonesia dengan jangkauan luas.',
  },
  {
    id: 'nr-n5', band: 'n5', gen: '5G NR', name: 'CLR 850', duplex: 'FDD',
    uplinkMhz: '824 – 849', downlinkMhz: '869 – 894',
    bandwidths: ['5', '10', '15', '20'], arfcnMin: 173800, arfcnMax: 178800,
    dlLowMhz: 869, dlHighMhz: 894, regions: ['Asia', 'Americas'],
    notes: 'Low-band 5G untuk jangkauan luas & indoor.',
  },
  {
    id: 'nr-n8', band: 'n8', gen: '5G NR', name: 'E-GSM 900', duplex: 'FDD',
    uplinkMhz: '880 – 915', downlinkMhz: '925 – 960',
    bandwidths: ['5', '10', '15', '20'], arfcnMin: 185000, arfcnMax: 192000,
    dlLowMhz: 925, dlHighMhz: 960, regions: ['Asia', 'Europe'],
    notes: 'Low-band 900 MHz untuk penetrasi rural & bangunan.',
  },
  {
    id: 'nr-n28', band: 'n28', gen: '5G NR', name: 'APT 700', duplex: 'FDD',
    uplinkMhz: '703 – 748', downlinkMhz: '758 – 803',
    bandwidths: ['5', '10', '15', '20', '30'], arfcnMin: 151600, arfcnMax: 160600,
    dlLowMhz: 758, dlHighMhz: 803, regions: ['Asia-Pacific', 'Europe', 'Global'],
    indonesiaOperators: ['Kandidat Utama 5G Low-Band Indonesia'],
    notes: 'Band kunci cakupan 5G nasional pasca migrasi TV digital.',
  },
  {
    id: 'nr-n40', band: 'n40', gen: '5G NR', name: 'S-Band 2300', duplex: 'TDD',
    uplinkMhz: '2300 – 2400', downlinkMhz: '2300 – 2400',
    bandwidths: ['10', '20', '30', '40', '50', '60', '80', '100'], arfcnMin: 460000, arfcnMax: 480000,
    dlLowMhz: 2300, dlHighMhz: 2400, regions: ['Asia', 'Global'],
    indonesiaOperators: ['Telkomsel 5G'],
    notes: 'Band komersial 5G pertama di Indonesia oleh Telkomsel.',
  },
  {
    id: 'nr-n41', band: 'n41', gen: '5G NR', name: 'TDD 2500', duplex: 'TDD',
    uplinkMhz: '2496 – 2690', downlinkMhz: '2496 – 2690',
    bandwidths: ['20', '40', '60', '80', '100'], arfcnMin: 499200, arfcnMax: 537999,
    dlLowMhz: 2496, dlHighMhz: 2690, regions: ['Asia', 'Americas'],
    notes: 'Mid-band emas 5G dengan bandwidth lebar hingga 100 MHz.',
  },
  {
    id: 'nr-n71', band: 'n71', gen: '5G NR', name: '600 MHz', duplex: 'FDD',
    uplinkMhz: '663 – 698', downlinkMhz: '617 – 652',
    bandwidths: ['5', '10', '15', '20'], arfcnMin: 123400, arfcnMax: 130400,
    dlLowMhz: 617, dlHighMhz: 652, regions: ['Americas'],
    notes: 'Low-band 5G jangkauan sangat jauh di Amerika Utara.',
  },
  {
    id: 'nr-n77', band: 'n77', gen: '5G NR', name: 'C-Band 3.7 GHz', duplex: 'TDD',
    uplinkMhz: '3300 – 4200', downlinkMhz: '3300 – 4200',
    bandwidths: ['20', '40', '60', '80', '100'], arfcnMin: 620000, arfcnMax: 680000,
    dlLowMhz: 3300, dlHighMhz: 4200, regions: ['Global'],
    notes: 'Band 5G kapasitas tinggi global dengan latensi rendah.',
  },
  {
    id: 'nr-n78', band: 'n78', gen: '5G NR', name: 'C-Band 3.5 GHz', duplex: 'TDD',
    uplinkMhz: '3300 – 3800', downlinkMhz: '3300 – 3800',
    bandwidths: ['10', '20', '40', '60', '80', '100'], arfcnMin: 620000, arfcnMax: 653333,
    dlLowMhz: 3300, dlHighMhz: 3800, regions: ['Asia', 'Europe', 'Global'],
    indonesiaOperators: ['Kandidat Utama 5G Mid-Band Indonesia'],
    notes: 'Band 5G paling banyak diadopsi di seluruh dunia (subset n77).',
  },
  {
    id: 'nr-n79', band: 'n79', gen: '5G NR', name: '4.7 GHz', duplex: 'TDD',
    uplinkMhz: '4400 – 5000', downlinkMhz: '4400 – 5000',
    bandwidths: ['40', '50', '60', '80', '100'], arfcnMin: 693334, arfcnMax: 733333,
    dlLowMhz: 4400, dlHighMhz: 5000, regions: ['Asia'],
    notes: 'High mid-band untuk kapasitas padat di Jepang/Tiongkok.',
  },
  {
    id: 'nr-n257', band: 'n257', gen: '5G NR', name: 'mmWave 28 GHz', duplex: 'TDD',
    uplinkMhz: '26500 – 29500', downlinkMhz: '26500 – 29500',
    bandwidths: ['50', '100', '200', '400'], arfcnMin: 2054166, arfcnMax: 2104165,
    dlLowMhz: 26500, dlHighMhz: 29500, regions: ['Asia', 'Americas'],
    notes: 'mmWave FR2 throughput multi-Gbps untuk jarak pendek (line of sight).',
  },
  {
    id: 'nr-n258', band: 'n258', gen: '5G NR', name: 'mmWave 26 GHz', duplex: 'TDD',
    uplinkMhz: '24250 – 27500', downlinkMhz: '24250 – 27500',
    bandwidths: ['50', '100', '200', '400'], arfcnMin: 2016667, arfcnMax: 2070832,
    dlLowMhz: 24250, dlHighMhz: 27500, regions: ['Europe', 'Asia', 'Global'],
    notes: 'mmWave FR2 standar Eropa & Asia-Pasifik.',
  },
  {
    id: 'nr-n260', band: 'n260', gen: '5G NR', name: 'mmWave 39 GHz', duplex: 'TDD',
    uplinkMhz: '37000 – 40000', downlinkMhz: '37000 – 40000',
    bandwidths: ['50', '100', '200', '400'], arfcnMin: 2229166, arfcnMax: 2279165,
    dlLowMhz: 37000, dlHighMhz: 40000, regions: ['Americas'],
    notes: 'mmWave FR2 frekuensi tinggi untuk stadion/hotspot padat.',
  },
  {
    id: 'nr-n261', band: 'n261', gen: '5G NR', name: 'mmWave 28 GHz (Upper)', duplex: 'TDD',
    uplinkMhz: '27500 – 28350', downlinkMhz: '27500 – 28350',
    bandwidths: ['50', '100', '200', '400'], arfcnMin: 2070833, arfcnMax: 2084999,
    dlLowMhz: 27500, dlHighMhz: 28350, regions: ['Americas'],
    notes: 'Subset n257 yang digunakan operator AS.',
  },
];

export const ALL_BANDS: CellularBand[] = [...LTE_BANDS, ...NR_BANDS];

export function lookupBandByArfcn(arfcn: number): CellularBand | null {
  if (!Number.isFinite(arfcn) || arfcn < 0) return null;
  for (const b of ALL_BANDS) {
    if (arfcn >= b.arfcnMin && arfcn <= b.arfcnMax) return b;
  }
  return null;
}

export function calculateEarfcnDownlinkMhz(earfcn: number): { band: CellularBand; freqMhz: number } | null {
  const b = LTE_BANDS.find((x) => earfcn >= x.arfcnMin && earfcn <= x.arfcnMax);
  if (!b) return null;
  const freq = b.dlLowMhz + 0.1 * (earfcn - b.arfcnMin);
  return { band: b, freqMhz: Number(freq.toFixed(1)) };
}

export function calculateNrArfcnMhz(nrarfcn: number): number | null {
  if (nrarfcn < 0 || nrarfcn > 3279165) return null;
  if (nrarfcn <= 599999) return Number((0.005 * nrarfcn).toFixed(2));
  if (nrarfcn <= 2016666) return Number((3000 + 0.015 * (nrarfcn - 600000)).toFixed(2));
  return Number((24250.08 + 0.06 * (nrarfcn - 2016667)).toFixed(2));
}

export function findBandByName(query: string): CellularBand | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  return ALL_BANDS.find((b) => q.includes(b.band.toLowerCase()) || q.includes(`band ${b.band.replace(/^[bn]/i, '')}`)) || null;
}
