// Günün sepetini ve yayınlanacak dosyaları üretir.
// Girdi: data/state.json, data/history/*.json, data/manual/ikonik.json
// Çıktı: data/daily/GUN.json (kalıcı arşiv) ve dist/ (GitHub Pages'e yüklenen klasör)
//
// Çalıştırma:  node scripts/build.mjs

import { cp, rm, readdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { todayTR, dayIndex, shardOf, rng, readJSON, writeJSON, log } from './lib.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const cfg = await readJSON(path.join(ROOT, 'config.json'));
const today = process.env.TODAY || todayTR(cfg.timezoneOffsetHours);
const D = p => path.join(ROOT, p);
const AYLAR = ['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];
const trDate = d => { const [y, m, g] = d.split('-').map(Number); return `${g} ${AYLAR[m - 1]} ${y}`; };
const BASE_DAY = dayIndex('2026-12-22'); // Sepet #1

const iconic = await readJSON(D('data/manual/ikonik.json'));
const state = existsSync(D('data/state.json')) ? await readJSON(D('data/state.json')) : { products: {} };
const usedFile = D('data/used.json');
const used = existsSync(usedFile) ? await readJSON(usedFile) : {};

function iconicItem(it) {
  const series = it.series.map(([t, v, note]) => ({ t, v, note }));
  return { id: it.id, kind: 'ikonik', cat: it.cat, name: it.name, tags: it.tags, unit: it.unit, img: '',
    series, now: series.at(-1), old: series[0], src: it.src };
}

async function marketItem(id, p) {
  const sh = await readJSON(D(`data/history/${shardOf(id)}.json`)).catch(() => ({}));
  const pts = (sh[id] || []).map(([t, v]) => ({ t, v, note: trDate(t) }));
  if (!pts.length || pts.at(-1).t !== p.seen) pts.push({ t: p.seen, v: p.last, note: trDate(p.seen) });
  const first = pts[0];
  const ageDays = dayIndex(pts.at(-1).t) - dayIndex(first.t);
  return { id, kind: 'market', cat: p.c, name: p.n, tags: [p.b, p.u, p.s].filter(Boolean), unit: 'adet', img: p.img,
    series: pts, now: pts.at(-1), old: ageDays >= 90 ? first : null,
    src: [['marketfiyati.org.tr', 'https://marketfiyati.org.tr']] };
}

async function pickBasket() {
  const r = rng(dayIndex(today) * 7919 + 13);
  const recent = new Set(Object.entries(used).filter(([, d]) => dayIndex(today) - dayIndex(d) < 60).map(([id]) => id));
  const items = [];

  // 1) İkonik ürün(ler): 10 yıllık kaynaklı seri
  const icoOrder = iconic.map((_, k) => (dayIndex(today) + k) % iconic.length);
  for (const i of icoOrder.slice(0, cfg.basket.iconicPerDay)) items.push(iconicItem(iconic[i]));

  // 2) Market ürünleri: ucuzdan pahalıya fiyat dilimlerinden birer tane
  const pool = Object.entries(state.products)
    .filter(([id, p]) => p.seen === today && p.last >= cfg.basket.minPrice && !recent.has(id))
    .sort((a, b) => a[1].last - b[1].last);
  const need = cfg.basket.size - items.length;
  if (pool.length >= need) {
    for (let k = 0; k < need; k++) {
      const lo = Math.floor(pool.length * k / need), hi = Math.floor(pool.length * (k + 1) / need);
      const [id, p] = pool[lo + Math.floor(r() * (hi - lo))];
      items.push(await marketItem(id, p));
    }
  } else {
    // Market verisi yoksa (ilk günler / kaynak kapalı) ikoniklerle tamamla
    for (const i of icoOrder.slice(cfg.basket.iconicPerDay, cfg.basket.size)) items.push(iconicItem(iconic[i]));
  }
  items.sort((a, b) => a.now.v - b.now.v);
  return items;
}

const dailyFile = D(`data/daily/${today}.json`);
let basket;
if (existsSync(dailyFile)) {
  basket = await readJSON(dailyFile); // Gün içinde tekrar çalışırsa sepet değişmesin
} else {
  basket = { date: today, no: dayIndex(today) - BASE_DAY + 1, center: cfg.marketfiyati.center.name, items: await pickBasket() };
  for (const it of basket.items) if (it.kind === 'market') used[it.id] = today;
  await writeJSON(dailyFile, basket);
  await writeJSON(usedFile, used);
}

// dist/ klasörünü kur
await rm(D('dist'), { recursive: true, force: true });
await cp(D('public'), D('dist'), { recursive: true });
await cp(D('data/daily'), D('dist/daily'), { recursive: true });
await writeJSON(D('dist/today.json'), basket);
// Bağlantı yoksa bile oyun açılsın diye günün sepetini sayfaya da göm
const idx = D('dist/index.html');
const html = await readFile(idx, 'utf8');
await writeFile(idx, html.replace('const FALLBACK=null;/*FALLBACK*/', 'const FALLBACK=' + JSON.stringify(basket).replace(/</g, '\\u003c') + ';'));
const runs = state.runs || [];
await writeJSON(D('dist/meta.json'), {
  updated: today, products: Object.keys(state.products).length, lastRun: runs.at(-1) || null,
  days: (await readdir(D('data/daily'))).length,
});
log(`Sepet #${basket.no} (${today}): ${basket.items.map(i => i.name).join(' · ')}`);
