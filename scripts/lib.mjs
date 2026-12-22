import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

export const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
export const sleep = ms => new Promise(r => setTimeout(r, ms));

// Türkiye saatine göre bugünün tarihi (YYYY-AA-GG)
export function todayTR(offsetHours = 3, now = Date.now()) {
  return new Date(now + offsetHours * 3600e3).toISOString().slice(0, 10);
}
export const dayIndex = date => Math.floor(Date.parse(date + 'T00:00:00Z') / 864e5);

// Ürün kimliğini 256 dosyadan birine dağıtır
export function shardOf(id) {
  let h = 2166136261;
  for (const ch of String(id)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 256).toString(16).padStart(2, '0');
}

export function median(a) {
  const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// Tarihe bağlı, herkes için aynı rastgele sayı üreteci
export function rng(seed) {
  let s = seed | 0;
  return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

export const readJSON = async f => JSON.parse(await readFile(f, 'utf8'));
export async function writeJSON(f, v, pretty = false) {
  await mkdir(path.dirname(f), { recursive: true });
  await writeFile(f, JSON.stringify(v, null, pretty ? 1 : 0) + '\n');
}
