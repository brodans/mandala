export function dbmToMw(dbm: number): number {
  return Math.pow(10, dbm / 10);
}

export function mwToDbm(mw: number): number {
  if (mw <= 0) return -Infinity;
  return 10 * Math.log10(mw);
}

export function dbmToDbuV(dbm: number, impedanceOhm = 50): number {
  // For 50 ohm: dBuV = dBm + 107; for 75 ohm: dBm + 108.75
  return dbm + 90 + 10 * Math.log10(impedanceOhm);
}

export function dbmToAsuLte(dbm: number): number {
  // 3GPP TS 36.133 RSRP mapping: ASU = RSRP + 140 (clamped 0..97)
  return Math.max(0, Math.min(97, Math.round(dbm + 140)));
}

export function asuToDbmLte(asu: number): number {
  return Math.max(-140, Math.min(-43, Math.round(asu - 140)));
}

export function fsplDb(distanceKm: number, freqMhz: number): number {
  if (distanceKm <= 0 || freqMhz <= 0) return 0;
  return 20 * Math.log10(distanceKm) + 20 * Math.log10(freqMhz) + 32.44;
}

export function fresnelRadiusMeters(distanceKm: number, freqGhz: number, zone = 1): number {
  if (distanceKm <= 0 || freqGhz <= 0) return 0;
  // Simplified midpoint Fresnel radius: r = 8.656 * sqrt(n * D_km / f_GHz)
  return 8.656 * Math.sqrt((zone * distanceKm) / freqGhz);
}

export interface LinkBudgetResult {
  fspl: number;
  receivedDbm: number;
  fadeMarginDb: number;
  viable: boolean;
  quality: string;
}

export function calculateLinkBudget(params: {
  txPowerDbm: number;
  txGainDbi: number;
  rxGainDbi: number;
  cableLossDb: number;
  distanceKm: number;
  freqMhz: number;
  rxSensitivityDbm: number;
}): LinkBudgetResult {
  const fspl = fsplDb(params.distanceKm, params.freqMhz);
  const receivedDbm = params.txPowerDbm + params.txGainDbi + params.rxGainDbi - params.cableLossDb - fspl;
  const fadeMarginDb = receivedDbm - params.rxSensitivityDbm;
  const viable = fadeMarginDb >= 10;
  const quality =
    fadeMarginDb >= 25 ? 'Sangat Stabil' :
    fadeMarginDb >= 15 ? 'Stabil' :
    fadeMarginDb >= 10 ? 'Cukup (Marginal)' :
    fadeMarginDb >= 0 ? 'Lemah / Rentan Drop' : 'Tidak Terhubung';
  return {
    fspl: Number(fspl.toFixed(2)),
    receivedDbm: Number(receivedDbm.toFixed(2)),
    fadeMarginDb: Number(fadeMarginDb.toFixed(2)),
    viable,
    quality,
  };
}

export function shannonCapacityMbps(bandwidthMhz: number, snrDb: number): number {
  if (bandwidthMhz <= 0) return 0;
  const snrLinear = Math.pow(10, snrDb / 10);
  return Number((bandwidthMhz * Math.log2(1 + snrLinear)).toFixed(2));
}

export interface EciDecoded {
  eci: number;
  enodebId: number;
  sectorId: number;
  hex: string;
}

export function decodeLteEci(eci: number): EciDecoded | null {
  if (!Number.isFinite(eci) || eci < 0 || eci > 268435455) return null;
  const safe = Math.floor(eci);
  return {
    eci: safe,
    enodebId: Math.floor(safe / 256),
    sectorId: safe % 256,
    hex: '0x' + safe.toString(16).toUpperCase().padStart(7, '0'),
  };
}

export function evaluateSnr(sinrDb: number): { label: string; color: string; desc: string } {
  if (sinrDb >= 20) return { label: 'Sangat Bersih', color: 'var(--good)', desc: 'Ideal untuk modulasi 256-QAM & throughput maksimal.' };
  if (sinrDb >= 13) return { label: 'Baik', color: '#84cc16', desc: 'Koneksi stabil dengan interferensi rendah.' };
  if (sinrDb >= 0) return { label: 'Sedang', color: 'var(--warn)', desc: 'Terdapat noise/interferensi dari sel tetangga.' };
  return { label: 'Buruk', color: 'var(--bad)', desc: 'Interferensi tinggi; kecepatan & stabilitas menurun drastis.' };
}

export function evaluateRsrq(rsrqDb: number): { label: string; color: string } {
  if (rsrqDb >= -10) return { label: 'Sangat Baik', color: 'var(--good)' };
  if (rsrqDb >= -15) return { label: 'Baik', color: '#84cc16' };
  if (rsrqDb >= -20) return { label: 'Cukup / Padat', color: 'var(--warn)' };
  return { label: 'Buruk / Kongesti', color: 'var(--bad)' };
}

export function formatMw(mw: number): string {
  if (mw >= 1000) return `${(mw / 1000).toFixed(3)} W`;
  if (mw >= 1) return `${mw.toFixed(3)} mW`;
  if (mw >= 0.001) return `${(mw * 1000).toFixed(3)} µW`;
  if (mw >= 1e-6) return `${(mw * 1e6).toFixed(3)} nW`;
  if (mw >= 1e-9) return `${(mw * 1e9).toFixed(3)} pW`;
  return `${mw.toExponential(3)} mW`;
}
