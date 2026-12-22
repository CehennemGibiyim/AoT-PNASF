#!/usr/bin/env node
/**
 * AoT-PNASF verified data scanner.
 * Gerçek piyasa API'si ve resmi Albion haber sayfası kullanılmadan
 * fırsat veya etkinlik uydurmaz.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');
const ITEMS_FILE = path.join(DATA_DIR, 'items-data.js');
const OPPORTUNITIES_FILE = path.join(DATA_DIR, 'opportunities.json');
const FEED_FILE = path.join(DATA_DIR, 'feed.json');
const PRICE_API = 'https://europe.albion-online-data.com/api/v2/stats/prices';
const NEWS_URL = 'https://albiononline.com/news';
// Cloudflare, GitHub Actions IP'lerinden albiononline.com/news'a403 veriyor.
// Yedek kaynak: Albion'un resmi Steam duyuru RSS akışı (aynı içerik).
const STEAM_RSS_URL = 'https://steamcommunity.com/games/761890/rss/';
const LOCATIONS = ['Caerleon', 'Bridgewatch', 'Martlock', 'Lymhurst', 'Thetford', 'Fort Sterling'];
const REQUEST_TIMEOUT = 25000;

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (_) { return fallback; }
}

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n', 'utf8');
}

function loadItems() {
  try {
    const source = fs.readFileSync(ITEMS_FILE, 'utf8');
    const match = source.match(/window\.AO_ITEMS\s*=\s*(\[[\s\S]*?\]);/);
    if (!match) return [];
    const items = JSON.parse(match[1]);
    const preferred = [
      // Çanta & Pelerin
      'T4_BAG', 'T5_BAG', 'T6_BAG', 'T7_BAG', 'T8_BAG',
      'T4_CAPE', 'T5_CAPE', 'T6_CAPE', 'T7_CAPE', 'T8_CAPE',
      'T6_CAPEITEM_FW_THETFORD', 'T6_CAPEITEM_FW_LYMHURST', 'T6_CAPEITEM_FW_MARTLOCK',
      'T6_CAPEITEM_FW_BRIDGEWATCH', 'T6_CAPEITEM_FW_FORTSTERLING', 'T6_CAPEITEM_UNDEAD',
      // Popüler silahlar
      'T5_2H_CLAYMORE', 'T6_2H_CLAYMORE', 'T7_2H_CLAYMORE', 'T8_2H_CLAYMORE',
      'T6_MAIN_SWORD', 'T7_MAIN_SWORD', 'T6_2H_AXE', 'T7_2H_AXE',
      'T6_2H_BOW', 'T7_2H_BOW', 'T6_2H_CROSSBOW', 'T6_MAIN_1HCROSSBOW',
      'T6_2H_FIRESTAFF', 'T6_MAIN_FIRESTAFF', 'T6_2H_FROSTSTAFF',
      'T6_MAIN_HOLYSTAFF', 'T6_2H_NATURESTAFF', 'T6_MAIN_DAGGER',
      // Popüler zırhlar
      'T6_ARMOR_LEATHER_SET1', 'T6_ARMOR_LEATHER_MORGANA', 'T6_ARMOR_CLOTH_SET1',
      'T6_ARMOR_PLATE_SET1', 'T6_ARMOR_PLATE_SET3',
      'T6_HEAD_CLOTH_SET1', 'T6_HEAD_LEATHER_SET2', 'T6_HEAD_PLATE_SET3',
      'T6_SHOES_CLOTH_SET1', 'T6_SHOES_LEATHER_SET1', 'T6_SHOES_PLATE_SET1',
      // Sarf malzemeleri & binekler
      'T6_POTION_HEAL', 'T7_POTION_HEAL', 'T8_POTION_HEAL',
      'T6_POTION_POISON', 'T8_POTION_STONESKIN',
      'T6_MEAL_STEW', 'T8_MEAL_STEW', 'T7_MEAL_OMELETTE', 'T7_MEAL_PIE',
      'T5_MOUNT_HORSE', 'T6_MOUNT_HORSE', 'T7_MOUNT_HORSE', 'T8_MOUNT_HORSE',
      'T5_MOUNT_OX', 'T6_MOUNT_OX', 'T8_MOUNT_OX',
      // İşlenmiş kaynaklar
      'T5_PLANKS', 'T6_PLANKS', 'T7_PLANKS',
      'T5_METALBAR', 'T6_METALBAR', 'T7_METALBAR',
      'T5_LEATHER', 'T6_LEATHER', 'T7_LEATHER',
      'T5_CLOTH', 'T6_CLOTH', 'T7_CLOTH',
    ];
    const ids = new Set(items.flatMap(item => (item.tiers || []).map(tier => `T${tier}_${item.id}`)));
    const selected = preferred.filter(id => ids.has(id));
    if (selected.length) return selected;
    return items
      .filter(item => item.tiers?.length && ['weapon', 'sword', 'armor', 'bag', 'cape', 'potion', 'food', 'mount'].includes(item.cat))
      .slice(0, 60)
      .flatMap(item => [`T${item.tiers[Math.min(2, item.tiers.length - 1)]}_${item.id}`]);
  } catch (error) {
    console.warn('[Scanner] Eşya verisi okunamadı:', error.message);
    return [];
  }
}

// Albion'un haber sayfası bot User-Agent'larını engelleyebiliyor (Cloudflare);
// HTML sayfası tarayıcı kimliğiyle, fiyat API'si bot kimliğiyle çekilir.
const BROWSER_UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

async function fetchText(url, userAgent = 'AoT-PNASF/verified-scanner') {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': userAgent, Accept: 'application/json,text/html' }
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.text();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchPrices(itemIds) {
  if (!itemIds.length) return [];
  const url = `${PRICE_API}/${itemIds.join(',')}.json?locations=${encodeURIComponent(LOCATIONS.join(','))}&qualities=1`;
  const text = await fetchText(url);
  const data = JSON.parse(text);
  return Array.isArray(data) ? data : [];
}

function buildOpportunities(rows) {
  const grouped = new Map();
  for (const row of rows) {
    const sell = Number(row.sell_price_min || 0);
    const buy = Number(row.buy_price_max || 0);
    if (!row.item_id || !row.city || sell <= 0 || buy <= 0) continue;
    const current = grouped.get(row.item_id) || { buys: [], sells: [] };
    current.sells.push({ city: row.city, price: sell, at: row.sell_price_min_date || row.timestamp });
    current.buys.push({ city: row.city, price: buy, at: row.buy_price_max_date || row.timestamp });
    grouped.set(row.item_id, current);
  }

  const results = [];
  for (const [item, values] of grouped) {
    const cheapest = values.sells.sort((a, b) => a.price - b.price)[0];
    const highest = values.buys.sort((a, b) => b.price - a.price)[0];
    if (!cheapest || !highest || cheapest.city === highest.city) continue;
    // Albion Online'da piyasa vergisi brüt kârdan değil satış fiyatından düşülür
    // (js/arbitrage.ts ile uyumlu muhafazakâr %6.5 = %4 vergi + %2.5 kurulum payı).
    const profit = Math.floor(highest.price * 0.935) - cheapest.price;
    if (profit < 500) continue;
    results.push({
      id: `market_${item}_${cheapest.city}_${highest.city}`,
      type: 'flip',
      item,
      itemName: item,
      from: cheapest.city,
      to: highest.city,
      buyPrice: Math.round(cheapest.price),
      sellPrice: Math.round(highest.price),
      profit,
      profitPercent: ((profit / cheapest.price) * 100).toFixed(1),
      timestamp: new Date().toISOString(),
      source: 'albion-online-data.com',
      verified: true
    });
  }
  return results.sort((a, b) => b.profit - a.profit).slice(0, 20);
}

function stripHtml(value) {
  return value.replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&#39;|&#x27;|&apos;/g, "'").replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}

function haberBaglantilari(html) {
  const seen = new Set();
  const items = [];
  // Yalnızca göreli /news/ bağlantıları değil, sayfada mutlak olarak da
  // verilen tüm haber bağlantıları yakalanır (sayfa şeması değişse bile).
  const pattern = /<a[^>]+href=["']([^"'\s]*\/news\/[^"'\s]*)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match;
  while ((match = pattern.exec(html)) && items.length < 8) {
    const title = stripHtml(match[2]);
    if (title.length < 8 || /read more|devamını oku/i.test(title)) continue;
    let url;
    try { url = new URL(match[1], NEWS_URL).toString(); } catch (_) { continue; }
    if (seen.has(url)) continue;
    seen.add(url);
    items.push({ title, type: 'official-news', summary: 'Albion Online resmi haber kaynağı', date: new Date().toISOString(), url, source: NEWS_URL, verified: true });
  }
  return items;
}

function cdataTemizle(deger) {
  return stripHtml(String(deger || '').replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, ''));
}

// Steam RSS öğelerini resmi habere çevirir. Açıklama/metin içindeki
// albiononline.com/news bağlantısı varsa onu kullanılır (asıl resmi URL);
// yoksa Steam duyuru bağlantısı kalır — yine resmi kaynaktır.
function steamRssItems(xml) {
  const seen = new Set();
  const items = [];
  const bloklar = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || [];
  for (const blok of bloklar) {
    if (items.length >= 8) break;
    const baslik = cdataTemizle((blok.match(/<title>([\s\S]*?)<\/title>/i) || [])[1]);
    if (!baslik || baslik.length < 8) continue;
    // Steam RSS <link> alanını da CDATA ile sarar — temizlenmeli
    const link = cdataTemizle((blok.match(/<link>([\s\S]*?)<\/link>/i) || [])[1]).trim();
    const pub = String((blok.match(/<pubDate>([\s\S]*?)<\/pubDate>/i) || [])[1] || '').trim();
    const resmi = (blok.match(/https?:\/\/albiononline\.com\/(?:news|update|changelog)\/[A-Za-z0-9\-_/]+/i) || [])[0];
    const url = resmi || link;
    if (!url || seen.has(url)) continue;
    seen.add(url);
    const tarih = pub ? new Date(pub) : null;
    items.push({
      title: baslik,
      type: 'official-news',
      summary: 'Albion Online resmi haber kaynağı (Steam duyuruları)',
      date: tarih && !Number.isNaN(tarih.getTime()) ? tarih.toISOString() : new Date().toISOString(),
      url,
      source: STEAM_RSS_URL,
      verified: true
    });
  }
  return items;
}

async function fetchOfficialNews() {
  const hatalar = [];

  // 1) Resmi haber sayfası: tarayıcı kimliğiyle dene, engellenirse bot
  //    kimliğiyle tekrar dene.
  try {
    let html;
    try {
      html = await fetchText(NEWS_URL, BROWSER_UA);
    } catch (_) {
      html = await fetchText(NEWS_URL);
    }
    const items = haberBaglantilari(html);
    if (items.length) return items;
    hatalar.push('sayfa: haber bağlantısı bulunamadı');
  } catch (error) {
    hatalar.push(`sayfa: ${error.message}`);
  }

  // 2) Steam RSS yedeği (Cloudflare403'e karşı)
  try {
    const xml = await fetchText(STEAM_RSS_URL, BROWSER_UA);
    const items = steamRssItems(xml);
    if (items.length) return items;
    hatalar.push('rss: öğe bulunamadı');
  } catch (error) {
    hatalar.push(`rss: ${error.message}`);
  }

  throw new Error(hatalar.join(' | '));
}

async function main() {
  console.log('[Scanner] Doğrulanmış veri taraması:', new Date().toISOString());
  const itemIds = loadItems();
  try {
    const rows = await fetchPrices(itemIds);
    const opportunities = buildOpportunities(rows);
    if (opportunities.length) {
      writeJson(OPPORTUNITIES_FILE, { lastUpdate: new Date().toISOString(), generatedBy: 'market-api', source: PRICE_API, opportunities });
      console.log(`[Scanner] ${opportunities.length} gerçek piyasa fırsatı kaydedildi.`);
    } else {
      console.warn('[Scanner] Geçerli fiyat bulunamadı; eski fırsat verisi korunuyor.');
    }
  } catch (error) {
    console.warn('[Scanner] Piyasa verisi alınamadı; eski fırsat verisi korunuyor:', error.message);
  }

  // Haber feed'i: sessizce eski hâlinde kalmaması için durum feed.json'a
  // yazılır; ancak aynı hata tekrar ediyorsa dosya değiştirilmez (gereksiz
  // bot commit'i üretmemek için).
  const feedDurumuGuncelle = (yeniDurum, extra = {}) => {
    const mevcut = readJson(FEED_FILE, { items: [] });
    if (mevcut.status === yeniDurum && (extra.lastError || '') === (mevcut.lastError || '')) return;
    writeJson(FEED_FILE, { ...mevcut, source: NEWS_URL, status: yeniDurum, ...extra });
    console.error(`[Scanner] Feed durumu güncellendi: ${yeniDurum}${extra.lastError ? ` (${extra.lastError})` : ''}`);
  };

  try {
    const news = await fetchOfficialNews();
    if (news.length) {
      // Haberler değişmediyse ve feed <24 saat tazeyse YAZMA: her koşuda
      // lastUpdate değiştiği için feed.json farkı → gereksiz bot commit'i +
      // deploy dispatch'i üretiyordu. (feed-health eşiği7 gün —24 saat
      // tazelik fazlasıyla yeterli.)
      const mevcut = readJson(FEED_FILE, { items: [] });
      const ozet = (liste) => JSON.stringify((liste || []).map((x) => `${x.title}|${x.url}`));
      const ayniHaberler = mevcut.status === 'ok' && ozet(mevcut.items) === ozet(news);
      const guncelMi = mevcut.lastUpdate && Date.now() - Date.parse(mevcut.lastUpdate) < 24 * 60 * 60 * 1000;
      if (ayniHaberler && guncelMi) {
        console.log('[Scanner] Haberler değişmedi ve feed <24 saat taze — feed.json yazılmadı.');
      } else {
        writeJson(FEED_FILE, { lastUpdate: new Date().toISOString(), source: news[0].source || NEWS_URL, status: 'ok', items: news });
        console.log(`[Scanner] ${news.length} resmi haber kaydedildi.`);
      }
    } else {
      console.error('[Scanner] Resmi haber başlığı bulunamadı — sayfa şeması değişmiş olabilir.');
      feedDurumuGuncelle('no_items_found');
    }
  } catch (error) {
    console.error('[Scanner] Resmi haber alınamadı:', error.message);
    feedDurumuGuncelle('fetch_error', { lastError: error.message });
  }
}

main().catch(error => {
  console.error('[Scanner] Beklenmeyen hata:', error.message);
  process.exitCode = 1;
});
