export interface IspInfo {
  asn: string;
  name: string;
  type: 'Fiber / Fixed' | 'Mobile' | 'Cloud / CDN' | 'Enterprise / IX';
  country: string;
  notes: string;
}

export const ISP_ASN_DIRECTORY: IspInfo[] = [
  { asn: 'AS7713', name: 'Telkom Indonesia (IndiHome / Astinet)', type: 'Fiber / Fixed', country: 'Indonesia', notes: 'Backbone terbesar nasional & transit utama domestik.' },
  { asn: 'AS23693', name: 'Telkomsel', type: 'Mobile', country: 'Indonesia', notes: 'Operator seluler terbesar di Indonesia.' },
  { asn: 'AS4761', name: 'Indosat Ooredoo Hutchison', type: 'Mobile', country: 'Indonesia', notes: 'Operator seluler & enterprise backbone.' },
  { asn: 'AS24203', name: 'XL Axiata', type: 'Mobile', country: 'Indonesia', notes: 'Operator seluler & XL Home fiber.' },
  { asn: 'AS17451', name: 'Biznet Networks', type: 'Fiber / Fixed', country: 'Indonesia', notes: 'Fiber optik simetris & data center nasional.' },
  { asn: 'AS58495', name: 'MyRepublic Indonesia', type: 'Fiber / Fixed', country: 'Indonesia', notes: 'ISP fiber gaming & residensial.' },
  { asn: 'AS45727', name: 'First Media / Link Net', type: 'Fiber / Fixed', country: 'Indonesia', notes: 'Jaringan hybrid fiber-coax & FTTH.' },
  { asn: 'AS131731', name: 'Smartfren Telecom', type: 'Mobile', country: 'Indonesia', notes: 'Jaringan seluler full 4G LTE.' },
  { asn: 'AS38758', name: 'Oxygen.id (Moratelindo)', type: 'Fiber / Fixed', country: 'Indonesia', notes: 'Backbone fiber bawah laut & FTTH.' },
  { asn: 'AS13335', name: 'Cloudflare Inc.', type: 'Cloud / CDN', country: 'Global', notes: 'CDN, DNS 1.1.1.1, dan edge speed test server.' },
  { asn: 'AS15169', name: 'Google LLC', type: 'Cloud / CDN', country: 'Global', notes: 'Google Cloud, YouTube, dan DNS 8.8.8.8.' },
  { asn: 'AS16509', name: 'Amazon AWS', type: 'Cloud / CDN', country: 'Global', notes: 'Infrastruktur cloud global AWS.' },
  { asn: 'AS8075', name: 'Microsoft Corporation', type: 'Cloud / CDN', country: 'Global', notes: 'Azure cloud, GitHub, Microsoft 365.' },
  { asn: 'AS32934', name: 'Meta Platforms (Facebook)', type: 'Cloud / CDN', country: 'Global', notes: 'WhatsApp, Instagram, Facebook CDN.' },
];

export function searchAsn(query: string): IspInfo[] {
  const q = query.trim().toLowerCase();
  if (!q) return ISP_ASN_DIRECTORY;
  return ISP_ASN_DIRECTORY.filter(
    (a) =>
      a.asn.toLowerCase().includes(q) ||
      a.name.toLowerCase().includes(q) ||
      a.country.toLowerCase().includes(q) ||
      a.type.toLowerCase().includes(q)
  );
}
