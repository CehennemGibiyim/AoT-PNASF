#!/usr/bin/env node
/**
 * E2E duman testi (Playwright).
 *
 * dist/ klasörünü yerelde sunar, sayfayı gerçek bir tarayıcıda açar ve
 * sessiz ölümleri yakalar:
 *   • yakalanmamış JS istisnaları (pageerror)
 *   • CSP ihlalleri (ör. unpkg izni unutulup Haritalar sekmesinin ölümesi)
 *   • temel kontroller: window.L (Leaflet), window.t (i18n), #newsBanner,
 *     sekme geçişi, AIFeed
 *
 * Tarayıcı stratejisi:
 *   1) sistem Chrome (CI: ubuntu-latest üzerinde hazır gelir) — channel:'chrome'
 *   2) Playwright indirdiği chromium
 *   3) ikisi de yoksa: REQUIRE_E2E=1 ise HATA, değilse atla (exit 0)
 *
 * Kullanım:
 *   npm run build && npm run test:e2e          # yerel
 *   REQUIRE_E2E=1 npm run test:e2e             # CI (tarayıcı zorunlu)
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const PORT = Number(process.env.E2E_PORT) || 4173;
const ZORUNLU = process.env.REQUIRE_E2E === '1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.map': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
};

function statikSunucu() {
  return http.createServer((istek, yanit) => {
    let yol = decodeURIComponent((istek.url || '/').split('?')[0]);
    if (yol === '/') yol = '/index.html';
    let dosya = path.join(DIST, yol);
    // Dizin kaçışı koruması
    if (!dosya.startsWith(DIST)) {
      yanit.writeHead(403); yanit.end(); return;
    }
    if (!fs.existsSync(dosya) || fs.statSync(dosya).isDirectory()) {
      // SPA fallback (uzantısız yollar)
      if (!path.extname(yol)) dosya = path.join(DIST, 'index.html');
      else { yanit.writeHead(404); yanit.end(); return; }
    }
    const uzanti = path.extname(dosya).toLowerCase();
    yanit.writeHead(200, { 'content-type': MIME[uzanti] || 'application/octet-stream' });
    fs.createReadStream(dosya).pipe(yanit);
  });
}

// GitHub Actions annotasyonu: log indirme engelli ortamlarda hataları
// check-runs annotations API üzerinden okunabilir kılar.
function bildir(seviye, mesaj) {
  if (process.env.GITHUB_ACTIONS === 'true') {
    console.log(`::${seviye}::${String(mesaj).replace(/\r?\n/g, ' | ')}`);
  }
}

async function tarayiciAc() {
  try {
    return { tarayici: await chromium.launch({ channel: 'chrome', headless: true }), kaynak: 'system-chrome' };
  } catch (_) { /* sistem chrome yok */ }
  try {
    return { tarayici: await chromium.launch({ headless: true }), kaynak: 'playwright-chromium' };
  } catch (_) { /* indirilmemiş */ }
  // CI'da son çare: chromium'u indirip yeniden dene (runner'da internet var)
  if (ZORUNLU) {
    console.log('Tarayıcı yok → playwright install chromium deneniyor...');
    try {
      const { execSync } = require('child_process');
      execSync('npx playwright install --with-deps chromium', { stdio: 'inherit', timeout: 300000 });
      return { tarayici: await chromium.launch({ headless: true }), kaynak: 'playwright-chromium-indirildi' };
    } catch (hata) {
      console.error('chromium indirilemedi:', hata.message);
    }
  }
  return null;
}

async function main() {
  if (!fs.existsSync(path.join(DIST, 'index.html'))) {
    console.error('❌ dist/index.html yok — önce `npm run build` çalıştırın.');
    process.exit(1);
  }

  const acilmis = await tarayiciAc();
  if (!acilmis) {
    const mesaj = 'Tarayıcı bulunamadı (system chrome ve playwright-chromium yok).';
    if (ZORUNLU) {
      console.error(`❌ E2E zorunlu ama ${mesaj}`);
      console.error("   CI önerisi: npx playwright install chromium veya CI runner'ında hazır Chrome kanalı.");
      bildir('error', `E2E: ${mesaj} (chromium indirme denemesi de başarısız)`);
      process.exit(1);
    }
    console.log(`⏭️  Atlandı: ${mesaj} (yerel ortam; CI'da REQUIRE_E2E=1 ile zorunlu)`);
    return;
  }

  const sunucu = statikSunucu();
  await new Promise((c) => sunucu.listen(PORT, '127.0.0.1', c));
  const url = `http://127.0.0.1:${PORT}/`;

  const hatalar = [];
  const notlar = [];
  let sayfa;

  try {
    const context = await acilmis.tarayici.newContext();
    sayfa = await context.newPage();

    sayfa.on('pageerror', (hata) => hatalar.push(`Yakalanmamış istisna: ${hata.message}`));

    // Şüpheli üçüncü taraf isteklerini izle (firebase/gstatic vb. kaynağı bulmak için)
    sayfa.on('request', (istek) => {
      const u = istek.url();
      if (/gstatic|firebase|googletagmanager|google-analytics/.test(u)) {
        let cerceve = '?';
        try {
          cerceve = istek.frame() === sayfa.mainFrame() ? 'ANA-SAYFA' : `frame:${istek.frame().url()}`;
        } catch (_) { /* yarım istek */ }
        const iz = `${u.slice(0, 140)} [${cerceve.slice(0, 120)}]`;
        console.log('  🔎 şüpheli istek:', iz);
        bildir('notice', `E2E iz: ${iz}`);
      }
    });
    sayfa.on('console', (msg) => {
      if (msg.type() !== 'error') return;
      const metin = msg.text();

      // Çerçeve: OOPIF (cross-origin iframe) mesajları Playwright'ta ana
      // çerçeveye atfedilebiliyor — bu yüzden ayrıca kaynağa da bakılır.
      let anaCercevede = true;
      try { anaCercevede = !msg.frame() || msg.frame() === sayfa.mainFrame(); } catch (_) { /* yarım */ }
      let kaynak = '';
      try { kaynak = (msg.location() || {}).url || ''; } catch (_) { /* yarım */ }
      const bizimKaynak = !kaynak || /127\.0\.0\.1|localhost|blob:|about:blank/.test(kaynak);

      // CSP ihlalleri ana çerçevemizdeyse her zaman hatadır
      // (ör. unpkg script-src'de unutulursa Haritalar sekmesi ölürdü)
      if (metin.includes('Content Security Policy')) {
        if (anaCercevede) hatalar.push(`CSP ihlali: ${metin.slice(0, 300)}`);
        else notlar.push(`iframe CSP gürültüsü: ${metin.slice(0, 140)}`);
        return;
      }
      // Üçüncü taraf kaynaklı hatalar (gömülü iframe'lerin kendi bozuk
      // servisleri, ör. loot-logger viewer'ın Firebase anahtarı) gürültüdür.
      if (!anaCercevede || !bizimKaynak) {
        notlar.push(`üçüncü taraf gürültüsü [${(kaynak || '?').slice(0, 80)}]: ${metin.slice(0, 110)}`);
        return;
      }
      // OOPIF'te frame ve location atfetmesi güvenilmez (FirebaseError'de
      // ikisi de ana çerçeveye görünmüştü): mesaj yığınındaki tüm kaynaklar
      // üçüncü tarafsa (gstatic vb.) kesin kanıt — gürültü say.
      const yiginUrl = metin
        .split('\n')
        .filter((l) => l.trim().startsWith('at '))
        .flatMap((l) => [...l.matchAll(/https?:\/\/[^\s)]+/g)].map((m) => m[0]));
      if (yiginUrl.length > 0 && yiginUrl.every((u) => !/127\.0\.0\.1|localhost/.test(u))) {
        notlar.push(`üçüncü taraf yığını: ${yiginUrl[0].slice(0, 100)}`);
        return;
      }
      // Kaynak yükleme hataları ağ koşullarına duyarlıdır: not olarak geçer
      if (metin.includes('Failed to load resource') || metin.includes('net::ERR')) {
        notlar.push(`kaynak: ${metin.slice(0, 160)}`);
        return;
      }
      hatalar.push(`Konsol hatası: ${metin.slice(0, 300)}`);
    });

    bildir('notice', 'E2E aşama: tarayıcı açıldı, sayfaya gidiliyor');
    await sayfa.goto(url, { waitUntil: 'load', timeout: 30000 });
    await sayfa.waitForTimeout(2500);
    bildir('notice', 'E2E aşama: sayfa yüklendi (load + 2.5s)');

    // 1) Leaflet yüklü mü? (CSP/untuk regresyonu)
    try {
      await sayfa.waitForFunction(() => typeof window.L !== 'undefined', null, { timeout: 15000 });
      notlar.push('window.L tanımlı ✓');
    } catch {
      hatalar.push('window.L tanımsız — Leaflet yüklenmedi (CSP veya CDN)');
    }

    // 2) Temel modüller
    const temel = await sayfa.evaluate(() => ({
      t: typeof window.t === 'function',
      aif: typeof window.AIFeed === 'object' && window.AIFeed !== null,
      banner: !!document.getElementById('newsBanner'),
      ticker: !!document.getElementById('marketTicker'),
      pvpBtn: !!document.querySelector('.tab-btn[data-tab="tab-pvp"]'),
    }));
    if (!temel.t) hatalar.push('window.t (i18n) tanımsız');
    if (!temel.aif) hatalar.push('window.AIFeed tanımsız (smart-scanner yüklenmedi)');
    if (!temel.banner) hatalar.push('#newsBanner elementi yok');
    if (!temel.ticker) hatalar.push('#marketTicker elementi yok');
    if (!temel.pvpBtn) hatalar.push('PvP sekme düğmesi yok');

    // 3) Sekme geçişi: PvP sekmesi açılıyor mu?
    if (temel.pvpBtn) {
      await sayfa.click('.tab-btn[data-tab="tab-pvp"]');
      await sayfa.waitForTimeout(800);
      const acik = await sayfa.evaluate(() => {
        const bolum = document.getElementById('tab-pvp');
        return !!bolum && !bolum.classList.contains('hidden');
      });
      if (!acik) hatalar.push('PvP sekmesine geçiş yapılamadı');
      else notlar.push('PvP sekme geçişi ✓');
    }

    // 4) Haritalar sekmesi (ölü sekme kontrolü)
    const mapsBtn = await sayfa.evaluate(() => !!document.querySelector('.tab-btn[data-tab="tab-maps"]'));
    if (mapsBtn) {
      await sayfa.click('.tab-btn[data-tab="tab-maps"]');
      await sayfa.waitForTimeout(800);
      const acik = await sayfa.evaluate(() => {
        const bolum = document.getElementById('tab-maps');
        return !!bolum && !bolum.classList.contains('hidden');
      });
      if (!acik) hatalar.push('Haritalar sekmesine geçiş yapılamadı');
      else notlar.push('Haritalar sekme geçişi ✓');
    }

    // Hata varsa sayfa hâlâ açıkken kanıt topla (hangi frame/script yükledi?)
    if (hatalar.length) {
      try {
        const kanit = await sayfa.evaluate(() =>
          JSON.stringify({
            url: location.href,
            firebaseScripts: [...document.scripts].map((s) => s.src).filter((s) => /gstatic|firebase/.test(s)),
            iframes: [...document.querySelectorAll('iframe')].map((f) => f.src).slice(0, 8),
            scriptSayisi: document.scripts.length,
          })
        );
        hatalar.push(`Sayfa kanıtı: ${kanit.slice(0, 500)}`);
      } catch (_) { /* evaluate kapalı olabilir */ }
    }
  } finally {
    await acilmis.tarayici.close().catch(() => {});
    sunucu.close();
  }

  console.log('🧪 E2E duman testi —', new Date().toISOString());
  for (const n of notlar) console.log('  ✓', n);
  if (hatalar.length) {
    console.error(`\n❌ ${hatalar.length} hata:`);
    hatalar.forEach((h) => console.error('  -', h));
    hatalar.forEach((h) => bildir('error', `E2E: ${h}`));
    if (process.env.GITHUB_STEP_SUMMARY) {
      const fs2 = require('fs');
      fs2.appendFileSync(
        process.env.GITHUB_STEP_SUMMARY,
        '## 🧪 E2E duman testi: BAŞARISIZ\n\n' + hatalar.map((h) => `- ${h}`).join('\n') + '\n'
      );
    }
    process.exit(1);
  }
  bildir('notice', 'E2E aşama: tüm kontroller geçti');
  console.log('\n✅ E2E duman testi başarılı.');
}

main().catch((hata) => {
  console.error('❌ E2E beklenmeyen hata:', hata);
  bildir('error', `E2E beklenmeyen hata: ${hata && hata.message ? hata.message : hata}`);
  process.exit(1);
});
