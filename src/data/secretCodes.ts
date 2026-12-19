export interface SecretCode {
  code: string;
  vendor: 'Universal' | 'Samsung' | 'Xiaomi / Poco' | 'Oppo / Realme' | 'Vivo' | 'Google / Pixel';
  title: string;
  description: string;
  safety: 'Aman' | 'Hati-hati';
}

export const ANDROID_SECRET_CODES: SecretCode[] = [
  { code: '*#*#4636#*#*', vendor: 'Universal', title: 'Testing / Radio Info', description: 'Membuka informasi telepon, status sinyal, dan pilihan kunci LTE/NR Only.', safety: 'Aman' },
  { code: '*#06#', vendor: 'Universal', title: 'Cek IMEI / MEID', description: 'Menampilkan nomor identitas IMEI perangkat (SIM 1 & SIM 2).', safety: 'Aman' },
  { code: '*#*#426#*#*', vendor: 'Universal', title: 'FCM / Google Play Services', description: 'Diagnostik koneksi Firebase Cloud Messaging & notifikasi push.', safety: 'Aman' },
  { code: '*#*#232339#*#*', vendor: 'Universal', title: 'Wi-Fi Test', description: 'Menu uji sinyal dan transmisi modul Wi-Fi.', safety: 'Aman' },
  { code: '*#*#232338#*#*', vendor: 'Universal', title: 'Alamat MAC Wi-Fi', description: 'Menampilkan alamat MAC asli perangkat Wi-Fi (tergantung ROM).', safety: 'Aman' },
  { code: '*#*#1472365#*#*', vendor: 'Universal', title: 'GPS Quick Test', description: 'Uji kecepatan penguncian satelit GPS perangkat.', safety: 'Aman' },
  { code: '*#*#232331#*#*', vendor: 'Universal', title: 'Bluetooth Test', description: 'Pengujian konektivitas & RF Bluetooth.', safety: 'Aman' },
  { code: '*#*#0*#*#*', vendor: 'Universal', title: 'LCD & Sensor Test', description: 'Tes layar sentuh, warna, getar, dan sensor.', safety: 'Aman' },
  { code: '*#0011#', vendor: 'Samsung', title: 'ServiceMode RF Info', description: 'Menampilkan Band, EARFCN, CA, SINR, RSRP, RSRQ secara sangat detail.', safety: 'Aman' },
  { code: '*#2263#', vendor: 'Samsung', title: 'RF Band Selection', description: 'Menu pemilihan & penguncian band LTE/5G NR spesifik (tergantung CSC).', safety: 'Hati-hati' },
  { code: '*#0228#', vendor: 'Samsung', title: 'Battery Status / ADC', description: 'Informasi tegangan, level, dan suhu baterai.', safety: 'Aman' },
  { code: '*#9900#', vendor: 'Samsung', title: 'SysDump Menu', description: 'Diagnostik log sistem & pembersihan dumpstate.', safety: 'Hati-hati' },
  { code: '*#0*#', vendor: 'Samsung', title: 'Hardware Diagnostics', description: 'Tes layar, speaker, kamera, dan seluruh sensor Samsung.', safety: 'Aman' },
  { code: '*#*#6484#*#*', vendor: 'Xiaomi / Poco', title: 'CIT Hardware Test', description: 'Menu diagnostik lengkap komponen hardware Xiaomi/HyperOS.', safety: 'Aman' },
  { code: '*#*#86583#*#*', vendor: 'Xiaomi / Poco', title: 'Toggle VoLTE Carrier Check', description: 'Mengaktifkan/menonaktifkan pengecekan VoLTE operator.', safety: 'Hati-hati' },
  { code: '*#*#869434#*#*', vendor: 'Xiaomi / Poco', title: 'Toggle VoWiFi Carrier Check', description: 'Mengaktifkan/menonaktifkan pengecekan VoWiFi (Wi-Fi Calling).', safety: 'Hati-hati' },
  { code: '*#*#726633#*#*', vendor: 'Xiaomi / Poco', title: 'Toggle 5G SA Check', description: 'Menampilkan opsi 5G Standalone pada ROM yang mendukung.', safety: 'Hati-hati' },
  { code: '*#899#', vendor: 'Oppo / Realme', title: 'Engineer Mode', description: 'Diagnostik hardware, versi firmware, dan status RF ColorOS/Realme UI.', safety: 'Aman' },
  { code: '*#800#', vendor: 'Oppo / Realme', title: 'Feedback & Log Tool', description: 'Pengambilan log jaringan, modem, dan performa.', safety: 'Hati-hati' },
  { code: '*#*#4838#*#*', vendor: 'Vivo', title: 'Phone Info (Funtouch)', description: 'Alternatif kode 4636 khusus perangkat Vivo untuk kunci 4G/5G.', safety: 'Aman' },
  { code: '*#558#', vendor: 'Vivo', title: 'Engineering Test', description: 'Pengujian pabrik layar, audio, dan konektivitas.', safety: 'Aman' },
  { code: '*#*#3646633#*#*', vendor: 'Universal', title: 'MTK Engineer Mode', description: 'Menu khusus chipset MediaTek (band locking, modem info, audio).', safety: 'Hati-hati' },
  { code: '*#*#72786#*#*', vendor: 'Google / Pixel', title: 'Carrier Provisioning', description: 'Reset konfigurasi jaringan/provisioning carrier (CDMA/Pixel).', safety: 'Hati-hati' },
];

export const SECRET_CODE_VENDORS = ['Semua', 'Universal', 'Samsung', 'Xiaomi / Poco', 'Oppo / Realme', 'Vivo', 'Google / Pixel'] as const;
