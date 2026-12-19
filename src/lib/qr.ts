/**
 * Minimal QR Code (byte mode, ECC level M) SVG generator.
 * Supports versions 1-10 which is enough for LAN URLs.
 * Based on the public-domain QR algorithm structure.
 */

// GF(256) math for Reed-Solomon
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
})();
function gfMul(a: number, b: number) { return a && b ? EXP[LOG[a] + LOG[b]] : 0; }
function polyMul(p: number[], q: number[]) {
  const r = new Array(p.length + q.length - 1).fill(0);
  for (let i = 0; i < p.length; i++) for (let j = 0; j < q.length; j++) r[i + j] ^= gfMul(p[i], q[j]);
  return r;
}
function rsGenerator(nsym: number) {
  let g = [1];
  for (let i = 0; i < nsym; i++) g = polyMul(g, [1, EXP[i]]);
  return g;
}
function rsCompute(data: number[], nsym: number) {
  const g = rsGenerator(nsym);
  const res = new Array(nsym).fill(0);
  for (const d of data) {
    const factor = d ^ res[0];
    res.shift(); res.push(0);
    for (let i = 0; i < g.length - 1; i++) res[i] ^= gfMul(g[i + 1], factor);
  }
  return res;
}

// Version/ECC tables for L/M/Q/H? We use M.
const ECC_M: Record<number, [number, number]> = {
  1:[1,10],2:[1,16],3:[1,26],4:[2,18],5:[2,24],6:[4,16],7:[4,20],8:[4,26],9:[4,30],10:[6,18]
};
const DATA_CODEWORDS_M: Record<number, number> = {
  1:16,2:28,3:44,4:64,5:86,6:108,7:124,8:154,9:182,10:216
};
const ALIGN_POS: Record<number, number[]> = {
  1:[],2:[6,18],3:[6,22],4:[6,26],5:[6,30],6:[6,34],7:[6,22,38],8:[6,24,42],9:[6,26,46],10:[6,28,50]
};

function encodeData(text: string, version: number): number[] {
  const bytes = Array.from(new TextEncoder().encode(text));
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => { for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); };
  pushBits(0b0100, 4); // byte mode
  const countLen = version < 10 ? 8 : 16;
  pushBits(bytes.length, countLen);
  for (const b of bytes) pushBits(b, 8);
  const totalBits = DATA_CODEWORDS_M[version] * 8;
  pushBits(0, Math.min(4, totalBits - bits.length)); // terminator
  while (bits.length % 8 !== 0) bits.push(0);
  const pad = [0xec, 0x11];
  let pi = 0;
  while (bits.length < totalBits) { pushBits(pad[pi++ % 2], 8); }
  const out: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0; for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
    out.push(v);
  }
  return out;
}

function makeBlocks(data: number[], version: number): number[] {
  const [numBlocks, eccPerBlock] = ECC_M[version];
  const total = DATA_CODEWORDS_M[version];
  const shortBlockLen = Math.floor(total / numBlocks);
  const longBlocks = total % numBlocks;
  const blocks: number[][] = [];
  const eccBlocks: number[][] = [];
  let offset = 0;
  for (let i = 0; i < numBlocks; i++) {
    const len = shortBlockLen + (i >= numBlocks - longBlocks ? 1 : 0);
    const d = data.slice(offset, offset + len);
    offset += len;
    blocks.push(d);
    eccBlocks.push(rsCompute(d, eccPerBlock));
  }
  const result: number[] = [];
  const maxLen = Math.max(...blocks.map(b => b.length));
  for (let i = 0; i < maxLen; i++) for (const b of blocks) if (i < b.length) result.push(b[i]);
  for (let i = 0; i < eccPerBlock; i++) for (const b of eccBlocks) result.push(b[i]);
  return result;
}

type Matrix = (0|1|null)[][];

function createMatrix(version: number): { m: Matrix; reserved: boolean[][]; size: number } {
  const size = version * 4 + 17;
  const m: Matrix = Array.from({ length: size }, () => Array(size).fill(null));
  const reserved: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const set = (r: number, c: number, v: 0|1, res = true) => { if (r>=0&&r<size&&c>=0&&c<size){ m[r][c]=v; if(res) reserved[r][c]=true; } };

  const placeFinder = (r: number, c: number) => {
    for (let dr = -1; dr <= 7; dr++) for (let dc = -1; dc <= 7; dc++) {
      const rr = r+dr, cc=c+dc; if (rr<0||rr>=size||cc<0||cc>=size) continue;
      const inOuter = dr===-1||dr===7||dc===-1||dc===7;
      const inInner = dr>=1&&dr<=5&&dc>=1&&dc<=5;
      const onRing = (dr===0||dr===6||dc===0||dc===6) && !inInner;
      const center = dr>=2&&dr<=4&&dc>=2&&dc<=4;
      if (inOuter) set(rr,cc,0);
      else if (center) set(rr,cc,1);
      else if (inInner && !center) set(rr,cc,0);
      else if (onRing) set(rr,cc,1);
      else set(rr,cc,0);
    }
  };
  placeFinder(0,0); placeFinder(0,size-7); placeFinder(size-7,0);

  // timing
  for (let i = 8; i < size - 8; i++) { set(6,i, (i%2===0)?1:0); set(i,6,(i%2===0)?1:0); }
  // dark module
  set(size-8, 8, 1);
  // reserve format areas
  for (let i=0;i<9;i++){ if(m[8][i]===null) set(8,i,0); if(m[i][8]===null) set(i,8,0); }
  for (let i=size-8;i<size;i++){ if(m[8][i]===null) set(8,i,0); if(m[i][8]===null) set(i,8,0); }
  // alignment
  const pos = ALIGN_POS[version];
  for (const r of pos) for (const c of pos) {
    if ((r<=8 && c<=8) || (r<=8 && c>=size-8) || (r>=size-8 && c<=8)) continue;
    for (let dr=-2;dr<=2;dr++) for (let dc=-2;dc<=2;dc++) {
      const on = Math.max(Math.abs(dr),Math.abs(dc))!==1;
      set(r+dr,c+dc,on?1:0);
    }
  }
  // version info areas reserved (v>=7) - skip for v<=10? v7+ needs version info
  if (version >= 7) {
    for (let i=0;i<6;i++) for (let j=0;j<3;j++){ set(i,size-11+j,0); set(size-11+j,i,0); }
  }
  return { m, reserved, size };
}

function placeData(m: Matrix, reserved: boolean[][], size: number, data: number[]) {
  const bits: number[] = [];
  for (const b of data) for (let i=7;i>=0;i--) bits.push((b>>i)&1);
  let bitIdx = 0;
  let dirUp = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    const rows = dirUp ? [...Array(size).keys()].reverse() : [...Array(size).keys()];
    for (const row of rows) {
      for (const dc of [0,-1]) {
        const c = col + dc;
        if (c < 0 || reserved[row][c]) continue;
        if (m[row][c] !== null) continue;
        m[row][c] = (bitIdx < bits.length ? bits[bitIdx++] : 0) as 0|1;
      }
    }
    dirUp = !dirUp;
  }
}

function maskFn(mask: number, r: number, c: number): boolean {
  switch(mask){
    case 0: return (r+c)%2===0;
    case 1: return r%2===0;
    case 2: return c%3===0;
    case 3: return (r+c)%3===0;
    case 4: return (Math.floor(r/2)+Math.floor(c/3))%2===0;
    case 5: return ((r*c)%2 + (r*c)%3)===0;
    case 6: return (((r*c)%2 + (r*c)%3)%2)===0;
    case 7: return (((r+c)%2 + (r*c)%3)%2)===0;
    default: return false;
  }
}

function applyMask(m: Matrix, reserved: boolean[][], size: number, mask: number): Matrix {
  const out = m.map(row => row.slice()) as Matrix;
  for (let r=0;r<size;r++) for (let c=0;c<size;c++) {
    const v = out[r][c];
    if (!reserved[r][c] && v !== null && maskFn(mask,r,c)) out[r][c] = (v ^ 1) as 0|1;
  }
  return out;
}

const FORMAT_BITS: number[] = (() => {
  // precomputed for ECC M (level bits 00) masks 0-7
  // generator 0x537, format = (level<<3|mask) then BCH
  const table: number[] = [];
  for (let mask=0; mask<8; mask++) {
    const data = (0b00 << 3) | mask; // M = 00
    let bits = data << 10;
    const gen = 0x537;
    let b = bits;
    for (let i=14;i>=10;i--) {
      if (b & (1<<i)) b ^= gen << (i-10);
    }
    const fmt = ((data << 10) | b) ^ 0x5412;
    table.push(fmt);
  }
  return table;
})();

function placeFormat(m: Matrix, size: number, mask: number) {
  const fmt = FORMAT_BITS[mask];
  const get = (i: number) => ((fmt >> i) & 1) as 0|1;
  // around top-left
  const posA: [number,number][] = [
    [8,0],[8,1],[8,2],[8,3],[8,4],[8,5],[8,7],[8,8],[7,8],[5,8],[4,8],[3,8],[2,8],[1,8],[0,8]
  ];
  const posB: [number,number][] = [
    [size-1,8],[size-2,8],[size-3,8],[size-4,8],[size-5,8],[size-6,8],[size-7,8],
    [8,size-8],[8,size-7],[8,size-6],[8,size-5],[8,size-4],[8,size-3],[8,size-2],[8,size-1]
  ];
  for (let i=0;i<15;i++){ const v=get(14-i); m[posA[i][0]][posA[i][1]]=v; m[posB[i][0]][posB[i][1]]=v; }
}

function penalty(m: Matrix, size: number): number {
  let p = 0;
  // rule 1: runs
  for (let r=0;r<size;r++){
    let run=1; for(let c=1;c<size;c++){ if(m[r][c]===m[r][c-1]){run++; if(run===5) p+=3; else if(run>5) p++; } else run=1; }
  }
  for (let c=0;c<size;c++){
    let run=1; for(let r=1;r<size;r++){ if(m[r][c]===m[r-1][c]){run++; if(run===5) p+=3; else if(run>5) p++; } else run=1; }
  }
  // rule 2: 2x2
  for (let r=0;r<size-1;r++) for(let c=0;c<size-1;c++){ const v=m[r][c]; if(v===m[r][c+1]&&v===m[r+1][c]&&v===m[r+1][c+1]) p+=3; }
  // rule 3: finder-like
  const pat1=[1,0,1,1,1,0,1,0,0,0,0];
  const pat2=[0,0,0,0,1,0,1,1,1,0,1];
  for (let r=0;r<size;r++) for(let c=0;c<=size-11;c++){
    let ok1=true,ok2=true; for(let k=0;k<11;k++){ if(m[r][c+k]!==pat1[k]) ok1=false; if(m[r][c+k]!==pat2[k]) ok2=false; }
    if(ok1||ok2) p+=40;
  }
  for (let c=0;c<size;c++) for(let r=0;r<=size-11;r++){
    let ok1=true,ok2=true; for(let k=0;k<11;k++){ if(m[r+k][c]!==pat1[k]) ok1=false; if(m[r+k][c]!==pat2[k]) ok2=false; }
    if(ok1||ok2) p+=40;
  }
  // rule 4: proportion
  let dark=0; for(let r=0;r<size;r++) for(let c=0;c<size;c++) if(m[r][c]===1) dark++;
  const pct = (dark*100)/(size*size);
  const k = Math.floor(Math.abs(pct-50)/5);
  p += k*10;
  return p;
}

export function makeQrSvg(text: string, opts?: { size?: number; margin?: number; fg?: string; bg?: string }): string {
  const sizePx = opts?.size ?? 240;
  const margin = opts?.margin ?? 4;
  const fg = opts?.fg ?? '#111827';
  const bg = opts?.bg ?? '#ffffff';

  // pick version
  const bytes = new TextEncoder().encode(text);
  let version = 0;
  for (let v=1; v<=10; v++) {
    const cap = DATA_CODEWORDS_M[v];
    // rough capacity check: 4(mode)+8/16(count)+bytes*8 + terminator
    const countLen = v < 10 ? 8 : 16;
    const needed = Math.ceil((4 + countLen + bytes.length * 8) / 8);
    if (needed <= cap) { version = v; break; }
  }
  if (!version) throw new Error('Text too long for QR (max version 10)');

  const data = encodeData(text, version);
  const codewords = makeBlocks(data, version);
  const { m, reserved, size } = createMatrix(version);
  placeData(m, reserved, size, codewords);

  let bestMask = 0; let bestScore = Infinity; let best: Matrix = m;
  for (let mask=0; mask<8; mask++) {
    const masked = applyMask(m, reserved, size, mask);
    placeFormat(masked, size, mask);
    if (version >= 7) applyVersionInfo(masked, size, version);
    const s = penalty(masked, size);
    if (s < bestScore) { bestScore = s; bestMask = mask; best = masked; }
  }
  // best already has format; ensure
  placeFormat(best, size, bestMask);
  if (version >= 7) applyVersionInfo(best, size, version);

  const total = size + margin * 2;
  const scale = sizePx / total;
  let path = '';
  for (let r=0;r<size;r++) {
    for (let c=0;c<size;c++) {
      if (best[r][c] === 1) {
        const x = (c + margin) * scale;
        const y = (r + margin) * scale;
        path += `M${x.toFixed(2)},${y.toFixed(2)}h${scale.toFixed(2)}v${scale.toFixed(2)}h-${scale.toFixed(2)}z `;
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sizePx} ${sizePx}" width="${sizePx}" height="${sizePx}" shape-rendering="crispEdges"><rect width="${sizePx}" height="${sizePx}" fill="${bg}"/><path d="${path.trim()}" fill="${fg}"/></svg>`;
}

const VERSION_INFO: Record<number, number> = {
  7: 0x07C94,8:0x085BC,9:0x09A99,10:0x0A4D3
};
function applyVersionInfo(m: Matrix, size: number, version: number) {
  const info = VERSION_INFO[version];
  if (!info) return;
  for (let i=0;i<18;i++) {
    const bit = ((info >> i) & 1) as 0|1;
    const r = Math.floor(i/3);
    const c = (i%3) + size - 11;
    m[r][c] = bit;
    m[c][r] = bit;
  }
}
