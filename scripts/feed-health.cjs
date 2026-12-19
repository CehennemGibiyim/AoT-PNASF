#!/usr/bin/env node
/**
 * AoT-PNASF feed sağlığı denetimi.
 *
 * Botlar veriyi sessizce güncellemeyi bırakabilir (ör. haber sayfası şeması
 * değişir); site o veriyi boş/eski hâliyle sunmaya devam eder ve kimse
 * fark etmez. Bu betik depodaki feed dosyalarının yaşını ve doluluğunu
 * kontrol eder:
 *
 *   node scripts/feed-health.cjs           # rapor basar, hata varsa çıkış 1
 *   node scripts/feed-health.cjs --strict   # aynı (CI için ayrım yok)
 *
 * Eşikler:
 *   pvp-feed.json      fetchedAt  > 45 dk   → UYARI
 *                      fetchedAt  > 6 saat  → HATA  (bkz. pvp-fetcher.yml notu:
 *                      GitHub schedule'ları bu repoda saatlerce gecikebiliyor)
 *   feed.json          items boş veya
 *                      lastUpdate > 7 gün   → HATA  (resmi haber bandı)
 *   opportunities.json lastUpdate > 48 saat → UYARI
 *   data/archive/*     generatedAt > 48 saat→ UYARI
 *
 * `npm run health` veya .github/workflows/feed-health.yml ile çalıştırılır.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DATA = path.join(ROOT, 'data');
const DK = 60 * 1000;
const SAAT = 60 * DK;
const GUN = 24 * SAAT;

const ESIGLER = {
  pvpFeed: 6 * SAAT,        // HATA eşiği
  pvpFeedUyari: 45 * DK,    // UYARI eşiği (GitHub schedule gecikmeleri normal)
  haberFeed: 7 * GUN,
  firsat: 48 * SAAT,
  arsiv: 48 * SAAT,
};

function oku(dosya) {
  try {
    return JSON.parse(fs.readFileSync(path.join(DATA, dosya), 'utf8'));
  } catch (_) {
    return null;
  }
}

function yasBilgisi(aniso) {
  if (!aniso) return { ms: Infinity, metin: 'tarih yok' };
  const ms = Date.now() - new Date(aniso).getTime();
  if (!Number.isFinite(ms)) return { ms: Infinity, metin: 'geçersiz tarih' };
  const dk = Math.round(ms / DK);
  const metin = dk < 90 ? `${dk} dk önce`
    : dk < 48 * 60 ? `${Math.round(dk / 60)} saat önce`
    : `${Math.round(dk / (60 * 24))} gün önce`;
  return { ms, metin };
}

const hatalar = [];
const uyarilar = [];
const bilgi = [];

function rapor(seviye, dosya, mesaj) {
  const satir = `${seviye === 'HATA' ? '✗' : seviye === 'UYARI' ? '⚠' : '✓'} ${dosya}: ${mesaj}`;
  if (seviye === 'HATA') hatalar.push(satir);
  else if (seviye === 'UYARI') uyarilar.push(satir);
  else bilgi.push(satir);
}

// --- PvP feed (pvp-fetcher.cjs, 5 dakikada bir) ---
const pvp = oku('pvp-feed.json');
if (!pvp) {
  rapor('HATA', 'pvp-feed.json', 'dosya okunamadı veya yok');
} else {
  const yas = yasBilgisi(pvp.fetchedAt);
  const sunucular = pvp.servers ? Object.keys(pvp.servers) : [];
  const killSayisi = sunucular.reduce(
    (t, s) => t + (Array.isArray(pvp.servers[s].recentKills) ? pvp.servers[s].recentKills.length : 0), 0);
  if (yas.ms > ESIGLER.pvpFeed) {
    rapor('HATA', 'pvp-feed.json', `bot verisi çok bayat (fetchedAt: ${yas.metin})`);
  } else if (!sunucular.length || !killSayisi) {
    rapor('HATA', 'pvp-feed.json', `sunucu/kill verisi boş (${sunucular.length} sunucu)`);
  } else if (yas.ms > ESIGLER.pvpFeedUyari) {
    rapor('UYARI', 'pvp-feed.json', `bot verisi bayat sayılır (fetchedAt: ${yas.metin})`);
  } else {
    rapor('OK', 'pvp-feed.json', `${killSayisi} kill, ${sunucular.length} sunucu · ${yas.metin}`);
  }
}

// --- Çevrimdışı arama dizini (pvp-fetcher.cjs) ---
const dizin = oku('search-index.json');
if (!dizin) {
  rapor('UYARI', 'search-index.json', 'dosya yok (çevrimdışı yedek arama çalışmaz)');
} else {
  const yas = yasBilgisi(dizin.generatedAt);
  const sayi = Array.isArray(dizin.players) ? dizin.players.length : 0;
  if (!sayi) {
    rapor('UYARI', 'search-index.json', 'boş (0 oyuncu)');
  } else if (yas.ms > 48 * SAAT) {
    rapor('UYARI', 'search-index.json', `${sayi} oyuncu ama bayat (${yas.metin})`);
  } else {
    rapor('OK', 'search-index.json', `${sayi} oyuncu · ${yas.metin}`);
  }
}

// --- Resmi haber feed'i (ai-scanner.js, 6 saatte bir) ---
const feed = oku('feed.json');
if (!feed) {
  rapor('HATA', 'feed.json', 'dosya okunamadı veya yok');
} else {
  const yas = yasBilgisi(feed.lastUpdate);
  const sayi = Array.isArray(feed.items) ? feed.items.length : 0;
  if (!sayi) {
    rapor('HATA', 'feed.json', `haber listesi boş (durum: ${feed.status || 'bilinmiyor'}, lastUpdate: ${yas.metin})`);
  } else if (yas.ms > ESIGLER.haberFeed) {
    rapor('HATA', 'feed.json', `${sayi} haber var ama bayat (lastUpdate: ${yas.metin})`);
  } else {
    rapor('OK', 'feed.json', `${sayi} haber · ${yas.metin}`);
  }
}

// --- Piyasa fırsatları (ai-scanner.js) ---
const firsatlar = oku('opportunities.json');
if (!firsatlar) {
  rapor('UYARI', 'opportunities.json', 'dosya yok');
} else {
  const yas = yasBilgisi(firsatlar.lastUpdate);
  const sayi = Array.isArray(firsatlar.opportunities) ? firsatlar.opportunities.length : 0;
  if (yas.ms > ESIGLER.firsat) {
    rapor('UYARI', 'opportunities.json', `fırsatlar bayat (${sayi} kayıt, ${yas.metin})`);
  } else {
    rapor('OK', 'opportunities.json', `${sayi} fırsat · ${yas.metin}`);
  }
}

// --- Günlük arşiv snapshot'ları (ao-archive.yml) ---
for (const dosya of ['archive/battles.json', 'archive/meta.json', 'archive/fame.json']) {
  const veri = oku(dosya);
  if (!veri) { rapor('UYARI', dosya, 'dosya yok'); continue; }
  const yas = yasBilgisi(veri.generatedAt || veri.lastUpdate);
  if (yas.ms > ESIGLER.arsiv) {
    rapor('UYARI', dosya, `snapshot bayat (${yas.metin})`);
  } else {
    rapor('OK', dosya, `taze (${yas.metin})`);
  }
}

// --- Rapor ---
console.log('🩺 Feed sağlığı denetimi —', new Date().toISOString());
for (const satir of [...bilgi, ...uyarilar, ...hatalar]) console.log(' ', satir);

if (hatalar.length) {
  console.error(`\n❌ ${hatalar.length} HATA, ${uyarilar.length} uyarı.`);
  console.error('   Bot commit\'leri data/ altındaki dosyaları güncellemiyor olabilir;');
  console.error('   ilgili workflow loglarına bakın (ai-bot.yml, pvp-fetcher.yml).');
  process.exit(1);
}
console.log(`\n✅ Feed'ler sağlıklı (${uyarilar.length} uyarı).`);
