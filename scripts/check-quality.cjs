const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const warnings = [];
const failures = [];

function read(relativePath) {
  const fullPath = path.join(ROOT, relativePath);
  return fs.existsSync(fullPath) ? fs.readFileSync(fullPath, 'utf8') : '';
}

// Üretilen/kopyalanan dizinler taranmaz: dist derleme çıktısı, Electron
// kabuğunun dist kopyası (desktop/electron/app) ve masaüstü çıktıları.
const ATLANAN_DIZINLER = new Set(['node_modules', 'dist', 'release', 'target', 'kurulum']);

function htmlFiles(directory = ROOT) {
  if (!fs.existsSync(directory)) return [];
  const goreli = path.relative(ROOT, directory).replace(/\\/g, '/');
  if (goreli === 'desktop/electron/app') return [];
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name.startsWith('.git') || ATLANAN_DIZINLER.has(entry.name)) return [];
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) return htmlFiles(fullPath);
    return entry.isFile() && entry.name.endsWith('.html') ? [fullPath] : [];
  });
}

function checkHtml(filePath) {
  const html = fs.readFileSync(filePath, 'utf8');
  const relative = path.relative(ROOT, filePath).replace(/\\/g, '/');
  const ids = new Set();
  for (const match of html.matchAll(/\bid=["']([^"']+)["']/gi)) {
    if (ids.has(match[1])) failures.push(`${relative}: yinelenen id=${match[1]}`);
    ids.add(match[1]);
  }
  for (const match of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/gi)) {
    const attrs = match[1];
    const body = match[2].replace(/<[^>]+>/g, '').trim();
    if (!body && !/aria-label=|title=/.test(attrs)) warnings.push(`${relative}: etiketsiz buton`);
  }
  for (const match of html.matchAll(/<img\b([^>]*)>/gi)) {
    if (!/\balt=/.test(match[1])) warnings.push(`${relative}: alt niteliği olmayan görsel`);
  }
}

for (const file of htmlFiles()) checkHtml(file);

const sizeLimits = [
  ['data/items-data.js', 450000],
  ['data/world-data.js', 120000],
  ['data/search-index.json', 700000],
  ['js/arbitrage.js', 155000],
  ['locales/tr-official.json', 620000]
];
for (const [relative, limit] of sizeLimits) {
  const file = path.join(ROOT, relative);
  if (fs.existsSync(file) && fs.statSync(file).size > limit) {
    warnings.push(`${relative}: parçalanması önerilen büyük dosya (${fs.statSync(file).size} byte)`);
  }
}

// ─── XSS TARAMASI ───
// innerHTML şablonuna değişken gömülüp kaçış yardımcısı kullanılmayan
// yerler XSS riski taşır. Verinin büyük kısmı kendi JSON'umuzdan geldiği
// için bilinçli olarak yalnızca uyarı verilir; hedef sayıyı sıfıra indirmektir.
const KACIS_ISARETLERI = /escapeHtml\s*\(|escapeText\s*\(|sanitizeAssetId\s*\(|\$\{String\s*\(/;

function tsFiles(directory) {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) return tsFiles(fullPath);
    return entry.isFile() && entry.name.endsWith('.ts') ? [fullPath] : [];
  });
}

function kacissizInnerHtmlSayisi(kaynak) {
  const satirlar = kaynak.split('\n');
  let sayac = 0;
  for (let i = 0; i < satirlar.length; i++) {
    if (!satirlar[i].includes('innerHTML')) continue;
    // Şablon backtick dengesi kapanana kadar sürer: tek satırlık atamada
    // ilk satırda, çok satırlıkta kapanış satırında biter.
    let denge = (satirlar[i].match(/`/g) || []).length;
    const pencere = [satirlar[i]];
    let j = i;
    while (denge % 2 === 1 && j + 1 < satirlar.length && j - i < 60) {
      j++;
      pencere.push(satirlar[j]);
      denge += (satirlar[j].match(/`/g) || []).length;
    }
    const metin = pencere.join('\n');
    i = j; // şablon gövdesi içindeki 'innerHTML' metinleri tekrar taranmaz
    if (!metin.includes('${')) continue;
    if (KACIS_ISARETLERI.test(metin)) continue;
    sayac++;
  }
  return sayac;
}

const xssBulunanlar = [];
for (const dir of ['js', 'lib']) {
  for (const file of tsFiles(path.join(ROOT, dir))) {
    const neden = kacissizInnerHtmlSayisi(fs.readFileSync(file, 'utf8'));
    if (neden) {
      xssBulunanlar.push(`${path.relative(ROOT, file).replace(/\\/g, '/')}: ${neden} kaçışsız innerHTML şablonu`);
    }
  }
}
for (const bildirim of xssBulunanlar) warnings.push(`${bildirim} (XSS riski)`);

if (failures.length) {
  console.error(`Kalite kontrolü başarısız (${failures.length} hata):`);
  failures.forEach((message) => console.error(`- ${message}`));
  process.exitCode = 1;
} else {
  console.log(`Kalite kontrolü başarılı: ${htmlFiles().length} HTML dosyası tarandı.`);
}
if (warnings.length) warnings.forEach((message) => console.warn(`Uyarı: ${message}`));
