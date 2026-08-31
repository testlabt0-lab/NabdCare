import { useMemo } from "react";

/**
 * Nabd — real QR encoder (no dependencies).
 * Byte mode · ECC level L · versions 1–5 (up to ~106 bytes) · mask 0.
 * Produces scannable codes (Reed-Solomon + BCH format info, ISO 18004 layout).
 */

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
})();
const mul = (a: number, b: number) => (a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]]);

function rsDivisor(degree: number): Uint8Array {
  const res = new Uint8Array(degree);
  res[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      res[j] = mul(res[j], root);
      if (j + 1 < degree) res[j] ^= res[j + 1];
    }
    root = mul(root, 2);
  }
  return res;
}

function rsRemainder(data: Uint8Array, divisor: Uint8Array): Uint8Array {
  const res = new Uint8Array(divisor.length);
  for (const b of data) {
    const factor = b ^ res[0];
    res.copyWithin(0, 1);
    res[res.length - 1] = 0;
    for (let i = 0; i < res.length; i++) res[i] ^= mul(divisor[i], factor);
  }
  return res;
}

/* [dataCodewords, ecCodewords] for ECC L, single block */
const VERSIONS = [
  [19, 7],
  [34, 10],
  [55, 15],
  [80, 20],
  [108, 26],
];

function qrMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  let ver = VERSIONS.findIndex(([dc]) => dc - 2 >= bytes.length);
  if (ver === -1) ver = 4;
  const [dataCw, ecCw] = VERSIONS[ver];
  const version = ver + 1;
  const size = 17 + version * 4;

  /* payload (truncate on UTF-8 char boundary if oversized) */
  let payload = bytes;
  if (payload.length > dataCw - 2) {
    payload = payload.slice(0, dataCw - 2);
    while (payload.length && (payload[payload.length - 1] & 0xc0) === 0x80) payload = payload.slice(0, -1);
    if (payload.length && payload[payload.length - 1] >= 0xc0) payload = payload.slice(0, -1);
  }

  /* bit stream: mode(0100) + length(8) + bytes + terminator + pad */
  const bits: number[] = [];
  const push = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  push(0b0100, 4);
  push(payload.length, 8);
  for (const b of payload) push(b, 8);
  push(0, Math.min(4, dataCw * 8 - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);
  const data = new Uint8Array(dataCw);
  bits.forEach((b, i) => {
    data[i >>> 3] |= b << (7 - (i & 7));
  });
  for (let i = bits.length / 8, p = 0; i < dataCw; i++, p++) data[i] = p % 2 === 0 ? 0xec : 0x11;

  const full = new Uint8Array(dataCw + ecCw);
  full.set(data);
  full.set(rsRemainder(data, rsDivisor(ecCw)), dataCw);

  /* matrix */
  const mod: boolean[][] = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const fn: boolean[][] = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const set = (r: number, c: number, dark: boolean, isFn = false) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      mod[r][c] = dark;
      if (isFn) fn[r][c] = true;
    }
  };

  /* finders + separators */
  const corners: [number, number][] = [[0, 0], [0, size - 7], [size - 7, 0]];
  for (const [r0, c0] of corners) {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = r0 + r, cc = c0 + c;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        const dark =
          r >= 0 && r <= 6 && c >= 0 && c <= 6 &&
          (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
        set(rr, cc, dark, true);
      }
    }
  }

  /* timing */
  for (let i = 8; i < size - 8; i++) {
    set(6, i, i % 2 === 0, true);
    set(i, 6, i % 2 === 0, true);
  }

  /* alignment (versions >= 2) */
  if (version >= 2) {
    const p = size - 7;
    for (let r = -2; r <= 2; r++) {
      for (let c = -2; c <= 2; c++) {
        set(p + r, p + c, Math.max(Math.abs(r), Math.abs(c)) !== 1, true);
      }
    }
  }

  /* dark module + reserved format areas */
  set(size - 8, 8, true, true);
  for (let i = 0; i < 8; i++) {
    fn[8][i] = true;
    fn[i][8] = true;
    fn[8][size - 1 - i] = true;
    fn[size - 1 - i][8] = true;
  }
  fn[8][8] = true;

  /* data zigzag */
  let bi = 0;
  const total = full.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        const upward = ((right + 1) & 2) === 0;
        const r = upward ? size - 1 - vert : vert;
        if (!fn[r][c] && bi < total) {
          mod[r][c] = ((full[bi >>> 3] >> (7 - (bi & 7))) & 1) === 1;
          bi++;
        }
      }
    }
  }

  /* mask 0: invert where (row + col) even */
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!fn[r][c] && (r + c) % 2 === 0) mod[r][c] = !mod[r][c];
    }
  }

  /* format info — ECC L (01), mask 0, BCH(15,5) */
  const data5 = (0b01 << 3) | 0;
  let d = data5 << 10;
  for (let i = 14; i >= 10; i--) if ((d >> i) & 1) d ^= 0x537 << (i - 10);
  const F = ((data5 << 10) | d) ^ 0x5412;
  const bit = (i: number) => ((F >> i) & 1) === 1;
  const copy1: [number, number][] = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  const copy2: [number, number][] = [
    [size - 1, 8], [size - 2, 8], [size - 3, 8], [size - 4, 8], [size - 5, 8], [size - 6, 8], [size - 7, 8],
    [8, size - 8], [8, size - 7], [8, size - 6], [8, size - 5], [8, size - 4], [8, size - 3], [8, size - 2], [8, size - 1],
  ];
  copy1.forEach(([r, c], i) => { mod[r][c] = bit(i); });
  copy2.forEach(([r, c], i) => { mod[r][c] = bit(i); });

  return mod;
}

export default function QRCode({ text, size = 132, className }: { text: string; size?: number; className?: string }) {
  const mod = useMemo(() => qrMatrix(text), [text]);
  const n = mod.length;
  const q = 4; // quiet zone
  let d = "";
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (mod[r][c]) d += `M${c + q} ${r + q}h1v1h-1z`;
    }
  }
  return (
    <svg
      viewBox={`0 0 ${n + q * 2} ${n + q * 2}`}
      width={size}
      height={size}
      className={className}
      shapeRendering="crispEdges"
      role="img"
      aria-label="رمز تحقق QR"
    >
      <rect width={n + q * 2} height={n + q * 2} fill="#ffffff" />
      <path d={d} fill="#0b2f26" />
    </svg>
  );
}
