// Minimal built-in OUI prefixes for offline vendor display (expandable).
const OUI: Record<string, string> = {
  "001A2B":"Cisco","000C29":"VMware","3C5AB4":"Google","F4F5E8":"Google","D850E6":"ASUSTeK","F0ADF7":"Huawei","FC48EF":"Huawei","2C957F":"ZTE",
  "A4E597":"Huawei","60E327":"TP-Link","50C7BF":"TP-Link","30B5C2":"TP-Link","C025E9":"TP-Link","1C3BF3":"TP-Link","54AF97":"TP-Link","B0BE76":"TP-Link",
  "C83A35":"Tenda","D8FEF3":"Xiaomi","64CC2E":"Xiaomi","3CCD57":"Xiaomi","286C07":"Xiaomi","F8A45F":"Xiaomi","E0B9A5":"Ubiquiti","24A43C":"Ubiquiti",
  "7483C2":"Ubiquiti","F81EDF":"Apple","A45E60":"Apple","D0C5F3":"Apple","88E9FE":"Apple","7C9A54":"Apple","001B63":"Apple","B827EB":"Raspberry Pi",
  "001422":"Dell","001D7E":"Cisco-Linksys","00259C":"Cisco-Linksys","44D9E7":"Ubiquiti","784558":"Ubiquiti","DC9FDB":"Ubiquiti","18E829":"Ubiquiti",
  "E063DA":"Apple","F0B429":"Xiaomi","34CE00":"Xiaomi","50EC50":"Xiaomi","04CF8C":"Xiaomi","ACF7F3":"Xiaomi","9C99A0":"Xiaomi",
  "90F652":"TP-Link","98DAC4":"TP-Link","A842A1":"TP-Link","B09575":"TP-Link","C006C3":"TP-Link","D807B6":"TP-Link","EC086B":"TP-Link",
  "F4EC38":"TP-Link","54C80F":"TP-Link","6466B3":"TP-Link","14CC20":"TP-Link","1C61B4":"TP-Link","3C846A":"TP-Link","5C628B":"TP-Link",
  "B4B024":"TP-Link","60A4B7":"TP-Link","7C8BCA":"TP-Link","A0F3C1":"TP-Link","C46E1F":"TP-Link","E894F6":"TP-Link","F81A67":"TP-Link",
  "001E58":"D-Link","1CBDB9":"D-Link","340804":"D-Link","B8A386":"D-Link","C8BE19":"D-Link","F07D68":"D-Link","78542E":"D-Link",
  "0024B2":"Netgear","204E7F":"Netgear","28C68E":"Netgear","4494FC":"Netgear","A42B8C":"Netgear","E0469A":"Netgear",
  "00095B":"Netgear","001F33":"Netgear","008EF2":"Netgear","2C30DE":"Netgear","84A423":"Netgear","9CD36D":"Netgear",
  "00156D":"Samsung","083D88":"Samsung","24F5AA":"Samsung","40B89A":"Samsung","5C0A5B":"Samsung","78BD2B":"Samsung","84119E":"Samsung",
  "A0CBFD":"Samsung","CC07AB":"Samsung","F0E77E":"Samsung","F4428F":"Samsung","E8E5D6":"Samsung","BC765E":"Samsung",
  "2C5491":"Huawei","3C4711":"Huawei","486276":"Huawei","5C7D5E":"Huawei","7C1AFC":"Huawei","8C34FD":"Huawei","AC853D":"Huawei",
  "C8D15E":"Huawei","D46AA8":"Huawei","E86819":"Huawei","F45595":"Huawei","04BD70":"Huawei","2469A5":"Huawei",
  "04F021":"Commscope/Ruckus","24C9A1":"Ruckus","2CB05D":"MikroTik","4CF95D":"MikroTik","6C3B6B":"MikroTik","74D435":"MikroTik","D4CA6D":"MikroTik","E48D8C":"MikroTik",
  "00E04C":"Realtek","525400":"QEMU/KVM","001C42":"Parallels","005056":"VMware","000569":"VMware","080027":"VirtualBox",
  "0001E3":"Siemens","0002B3":"Intel","000347":"Intel","000423":"Intel","000C8E":"Lenovo","0016D3":"Wistron","0019D2":"Intel","001B21":"Intel","001CBF":"Intel",
  "001DE0":"Intel","001E64":"Intel","001E65":"Intel","001F3B":"Intel","00215C":"Intel","0024D7":"Intel","002314":"Intel","0026C7":"Intel","002710":"Intel",
  "3C970E":"Intel","4C8093":"Intel","5C514F":"Intel","606720":"Intel","6C8814":"Intel","7C7A91":"Intel","8086F2":"Intel","8C705A":"Intel","94659C":"Intel",
  "A402B9":"Intel","B4B676":"Intel","D0ABD5":"Intel","E09467":"Intel","F81654":"Intel","FCF8AE":"Intel",
  "001018":"Broadcom","001BE9":"Broadcom","00206B":"Broadcom","18C086":"Broadcom","20C9D0":"Broadcom","2C9EFC":"Broadcom","3C6F45":"Broadcom","B4D3E1":"Broadcom",
  "0016F0":"Dell","001A33":"Dell","001C23":"Dell","001D09":"Dell","00219B":"Dell","002564":"Dell","00B0D0":"Dell","00A0C9":"Intel",
  "001247":"Samsung","0015B9":"Samsung","0018AF":"Samsung","001D25":"Samsung","00265D":"Samsung","30D6C9":"Samsung","34C3AC":"Samsung",
  "404B1D":"Samsung","4C66A6":"Samsung","50F0D3":"Samsung","5C497D":"Samsung","60A1D8":"Samsung","64B310":"Samsung","6C2F8A":"Samsung","7825AD":"Samsung",
  "00904C":"Epigram","0016B6":"Cisco-Linksys","0024A5":"Buffalo","1062EB":"D-Link","1C7EE5":"D-Link","28107B":"D-Link","ACF1DF":"D-Link",
  "000E8F":"Sercomm","001478":"MikroTik","68D79A":"Ubiquiti","802AA8":"Ubiquiti","B4FBE4":"Ubiquiti","F09FC2":"Ubiquiti",
  "001A11":"Google","54609A":"Google","94EB2C":"Google","F88FCA":"Google"
};

export function lookupVendor(bssid: string): string {
  const oui = (bssid || '').toUpperCase().replace(/[^A-F0-9]/g, '').slice(0, 6);
  if (oui.length < 6) return '';
  return OUI[oui] || '';
}
