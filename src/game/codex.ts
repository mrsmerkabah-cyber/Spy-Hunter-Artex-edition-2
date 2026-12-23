export const CODEX_ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

export const CODEX_MORSE: Record<string, string> = {
  A: '.-',
  B: '-...',
  C: '-.-.',
  D: '-..',
  E: '.',
  F: '..-.',
  G: '--.',
  H: '....',
  I: '..',
  J: '.---',
  K: '-.-',
  L: '.-..',
  M: '--',
  N: '-.',
  O: '---',
  P: '.--.',
  Q: '--.-',
  R: '.-.',
  S: '...',
  T: '-',
  U: '..-',
  V: '...-',
  W: '.--',
  X: '-..-',
  Y: '-.--',
  Z: '--..',
  '0': '-----',
  '1': '.----',
  '2': '..---',
  '3': '...--',
  '4': '....-',
  '5': '.....',
  '6': '-....',
  '7': '--...',
  '8': '---..',
  '9': '----.',
};

export interface CodexRow {
  ch: string;
  x: number;
  y: number;
  addr: string;
  morse: string;
  pulse: string;
  z: number;
  w: number;
  phi: number;
  decoded: string;
  ok: boolean;
}

export interface CodexFrame {
  cleaned: string;
  rows: CodexRow[];
  allOk: boolean;
  addrStream: string;
  pulseStream: string;
  normCheck: number;
  basisCount: number;
}

function bin3(n: number): string {
  return n.toString(2).padStart(3, '0');
}

export function codexState(ch: string): CodexRow {
  const k = CODEX_ALPHA.indexOf(ch);
  const x = (k % 6) + 1;
  const y = Math.floor(k / 6) + 1;
  const addr = bin3(x - 1) + bin3(y - 1);
  const morse = CODEX_MORSE[ch] ?? '';
  const pulse = morse
    .split('')
    .map((s) => (s === '.' ? '1' : '0'))
    .join('');
  const dots = (pulse.match(/1/g) || []).length;
  const z = pulse.length;
  const phi = z ? (Math.PI * dots) / z : 0;
  const w = Math.cos(phi);

  const rx = parseInt(addr.slice(0, 3), 2) + 1;
  const ry = parseInt(addr.slice(3, 6), 2) + 1;
  const decoded = CODEX_ALPHA[(ry - 1) * 6 + (rx - 1)] ?? '?';

  return {
    ch,
    x,
    y,
    addr,
    morse,
    pulse,
    z,
    w,
    phi,
    decoded,
    ok: decoded === ch,
  };
}

export function encodeCodexFrame(raw: string): CodexFrame {
  const cleaned = (raw || 'QUANTUM')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12);
  const source = cleaned.length > 0 ? cleaned : 'QUANTUM';
  const rows = source.split('').map(codexState);
  const allOk = rows.every((r) => r.ok);
  const addrStream = rows.map((r) => r.addr).join(' ');
  const pulseStream = rows.map((r) => r.pulse).join(' / ');
  return {
    cleaned: source,
    rows,
    allOk,
    addrStream,
    pulseStream,
    normCheck: 1,
    basisCount: rows.length,
  };
}
