import { keccak_256 } from '@noble/hashes/sha3';

const encoder = new TextEncoder();

export function bytesToHex(bytes: Uint8Array): string {
  let out = '0x';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

export function keccak256Utf8(input: string): string {
  return bytesToHex(keccak_256(encoder.encode(input)));
}

export function functionSelector(signature: string): string {
  return bytesToHex(keccak_256(encoder.encode(signature)).slice(0, 4));
}

export function encodeZeroArgCall(to: string, signature: string): { to: string; data: string } {
  return { to, data: functionSelector(signature) };
}

export function encodeUintArgCall(to: string, signature: string, value: bigint): { to: string; data: string } {
  return {
    to,
    data: `${functionSelector(signature)}${value.toString(16).padStart(64, '0')}`,
  };
}

export function strip0x(hex: string): string {
  return hex.startsWith('0x') ? hex.slice(2) : hex;
}

export function readWord(hex: string, wordIndex: number): string {
  const clean = strip0x(hex);
  const start = wordIndex * 64;
  if (clean.length < start + 64) {
    throw new Error(`ABI payload too short for word ${wordIndex} (len=${clean.length})`);
  }
  return clean.slice(start, start + 64);
}

export function decodeUintWord(hex: string, wordIndex = 0): bigint {
  return BigInt(`0x${readWord(hex, wordIndex)}`);
}

export function decodeBoolWord(hex: string, wordIndex = 0): boolean {
  return decodeUintWord(hex, wordIndex) !== 0n;
}

export function decodeAddressWord(hex: string, wordIndex = 0): string {
  const w = readWord(hex, wordIndex);
  return `0x${w.slice(24, 64).toLowerCase()}`;
}

export function decodeDynamicAddressArray(hex: string, offsetWordIndex = 0): string[] {
  const clean = strip0x(hex);
  const byteOffset = Number(decodeUintWord(hex, offsetWordIndex));
  const countWord = byteOffset / 32;
  if (!Number.isInteger(countWord) || clean.length < (countWord + 1) * 64) return [];
  const count = Number(decodeUintWord(hex, countWord));
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    out.push(decodeAddressWord(hex, countWord + 1 + i));
  }
  return out;
}

export function isZeroAddress(addr: string): boolean {
  return /^0x0{40}$/i.test(addr);
}

// Lido Dual Governance PercentD16: 1% = 1e16, 100% = 100 * 1e16 = 1e18
export function formatPercentD16(raw: string | bigint, decimals = 4): string {
  const val = typeof raw === 'bigint' ? raw : BigInt(raw);
  const pct = Number(val) / 1e16;
  if (!Number.isFinite(pct)) return String(raw);
  if (pct === 0) return '0%';
  return `${pct.toFixed(decimals).replace(/\.?0+$/, '')}%`;
}

export function formatEthAmount(raw: string | bigint, decimals = 4): string {
  const val = typeof raw === 'bigint' ? raw : BigInt(raw);
  const negative = val < 0n;
  const abs = negative ? -val : val;
  const factor = 10n ** 18n;
  const whole = abs / factor;
  const frac = abs % factor;
  if (frac === 0n) return `${negative ? '-' : ''}${whole.toLocaleString('en-US')}`;
  const f = frac.toString().padStart(18, '0').slice(0, decimals).replace(/0+$/, '');
  return `${negative ? '-' : ''}${whole.toLocaleString('en-US')}${f ? `.${f}` : ''}`;
}

export function formatDuration(raw: string | bigint): string {
  const seconds = Number(typeof raw === 'bigint' ? raw : BigInt(raw));
  if (!Number.isFinite(seconds) || seconds < 0) return `${String(raw)} s`;
  if (seconds === 0) return '0 s';
  if (seconds % 86400 === 0) {
    const d = seconds / 86400;
    return `${d} ${d === 1 ? 'day' : 'days'}`;
  }
  if (seconds % 3600 === 0) {
    const h = seconds / 3600;
    return `${h} ${h === 1 ? 'hour' : 'hours'}`;
  }
  if (seconds % 60 === 0) {
    const m = seconds / 60;
    return `${m} min`;
  }
  return `${seconds.toLocaleString('en-US')} s`;
}

export function formatTimestampIso(raw: string | bigint | number): string {
  const ts = typeof raw === 'number' ? raw : Number(typeof raw === 'bigint' ? raw : BigInt(raw));
  if (!Number.isFinite(ts) || ts <= 0) return 'Not set';
  return new Date(ts * 1000).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
}
