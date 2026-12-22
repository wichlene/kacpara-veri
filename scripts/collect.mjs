// Kaç Para? veri toplayıcı
// Market Fiyatı'ndan (marketfiyati.org.tr) kategori kategori ürün fiyatı çeker.
// Sadece fiyatı değişen ürünleri geçmişe yazar, böylece depo yıllarca küçük kalır.
//
// Çalıştırma:  node scripts/collect.mjs
// Sahte veriyle deneme:  MOCK=test/fixture.json node scripts/collect.mjs

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { todayTR, shardOf, median, readJSON, writeJSON, sleep, log } from './lib.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const cfg = await readJSON(path.join(ROOT, 'config.json'));
const mf = cfg.marketfiyati;
const STATE = path.join(ROOT, 'data', 'state.json');
const HIST = path.join(ROOT, 'data', 'history');
const today = process.env.TODAY || todayTR(cfg.timezoneOffsetHours);

// ---------- HTTP ----------
const mock = process.env.MOCK ? await readJSON(path.resolve(process.env.MOCK)) : null;

async function api(method, url, body) {
  if (mock) return mockApi(method, url, body);
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch(mf.baseUrl + url, {
        method,
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': cfg.userAgent },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(30000),
      });
      if (res.status === 429 || res.status >= 500) throw new Error('HTTP ' + res.status);
      if (!res.ok) { log(`Uyarı: ${url} -> HTTP ${res.status}`); return null; }
      return await res.json();
    } catch (e) {
      log(`Deneme ${attempt}/4 başarısız (${url}): ${e.message}`);
      await sleep(mf.delayMs * attempt * 2);
    }
  }
  return null;
}

function mockApi(method, url, body) {
  if (url.startsWith('/api/v1/info/categories')) return mock.categories;
  if (url === '/api/v2/nearest') return mock.nearest;
  if (url === '/api/v2/search') {
    const all = mock.search[body.keywords] || [];
    const page = all.slice(body.pages * body.size, (body.pages + 1) * body.size);
    return { numberOfFound: all.length, searchResultType: 1, content: page, facetMap: {} };
  }
  return null;
}

// ---------- Toplama ----------
async function collect() {
  const cats = await api('GET', '/api/v1/info/categories');
  if (!cats?.content?.length) throw new Error('Kategori listesi alınamadı. Kaynak değişmiş olabilir.');

  const depots = await api('POST', '/api/v2/nearest', {
    latitude: mf.center.latitude, longitude: mf.center.longitude, distance: mf.distanceKm,
  });
  if (!Array.isArray(depots) || !depots.length) throw new Error('Yakındaki market listesi alınamadı.');
  const depotIds = depots.map(d => d.id);
  log(`${cats.content.length} ana kategori, ${depotIds.length} market şubesi (${mf.center.name})`);

  const found = new Map();
  for (const main of cats.content) {
    for (const sub of main.subcategories || []) {
      for (let page = 0; page < mf.maxPagesPerCategory; page++) {
        if (found.size >= mf.maxProducts) break;
        const r = await api('POST', '/api/v2/search', {
          keywords: sub, pages: page, size: mf.pageSize,
          latitude: mf.center.latitude, longitude: mf.center.longitude,
          distance: mf.distanceKm, depots: depotIds, menuCategory: true,
        });
        if (!mock) await sleep(mf.delayMs);
        const items = r?.content || [];
        for (const p of items) {
          const prices = (p.productDepotInfoList || []).map(d => d.price).filter(x => typeof x === 'number' && x > 0);
          if (!p.id || !prices.length) continue;
          found.set(String(p.id), {
            n: p.title, b: p.brand || '', c: main.name, s: sub,
            u: [p.refinedVolumeOrWeight, p.refinedQuantityUnit].filter(Boolean).join(' '),
            img: p.imageUrl || '',
            price: Math.round(median(prices) * 100) / 100,
            min: Math.min(...prices), max: Math.max(...prices), shops: prices.length,
          });
        }
        if (items.length < mf.pageSize) break;
      }
    }
    log(`  ${main.name}: toplam ${found.size} ürün`);
  }
  return found;
}

// ---------- Kaydetme (sadece değişenler) ----------
async function save(found) {
  const state = existsSync(STATE) ? await readJSON(STATE) : { products: {}, runs: [] };
  const shards = new Map();
  const getShard = async k => {
    if (!shards.has(k)) {
      const f = path.join(HIST, k + '.json');
      shards.set(k, existsSync(f) ? await readJSON(f) : {});
    }
    return shards.get(k);
  };

  let changed = 0, added = 0;
  for (const [id, p] of found) {
    const prev = state.products[id];
    state.products[id] = { n: p.n, b: p.b, c: p.c, s: p.s, u: p.u, img: p.img, last: p.price, seen: today, first: prev?.first || today };
    if (!prev) added++;
    if (!prev || prev.last !== p.price) {
      const sh = await getShard(shardOf(id));
      (sh[id] ||= []).push([today, p.price]);
      changed++;
    }
  }
  state.runs = [...(state.runs || []), { date: today, products: found.size, changed, added }].slice(-60);

  await mkdir(HIST, { recursive: true });
  for (const [k, v] of shards) await writeJSON(path.join(HIST, k + '.json'), v);
  await writeJSON(STATE, state);
  log(`Kaydedildi: ${found.size} ürün, ${added} yeni, ${changed} fiyat değişikliği`);
}

try {
  const found = await collect();
  if (found.size === 0) throw new Error('Hiç ürün bulunamadı.');
  await save(found);
} catch (e) {
  // Toplama başarısız olsa bile mevcut veri korunur; oyun son veriyle çalışmaya devam eder.
  log('HATA: ' + e.message);
  process.exitCode = 1;
}
