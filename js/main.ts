// Global Data Pipeline Store
window.AOT_DATA = {
  weights: {},
  spells: {},
  locales: {}
};

let pipelineDataPromise = null;

async function loadOfficialLocaleCatalog() {
  try {
    const manifestResponse = await fetch('locales/tr-official-manifest.json', { cache: 'force-cache' });
    if (!manifestResponse.ok) throw new Error('locale manifest unavailable');
    const manifest = await manifestResponse.json();
    const files = Array.isArray(manifest.files) ? manifest.files : [];
    if (!files.length) throw new Error('locale manifest empty');
    const responses = await Promise.all(files.map((file) => fetch(`locales/${file}`, { cache: 'force-cache' })));
    const parts = await Promise.all(responses.map((response) => response.ok ? response.json() : {}));
    return Object.assign({}, ...parts);
  } catch (_) {
    try {
      const response = await fetch('locales/tr-official.json', { cache: 'force-cache' });
      return response.ok ? await response.json() : {};
    } catch (_) {
      return {};
    }
  }
}

async function loadPipelineData() {
  if (pipelineDataPromise) return pipelineDataPromise;
  pipelineDataPromise = (async () => {
  const readJson = async (response, fallback) => {
    if (!response || !response.ok) return fallback;
    try {
      const value = await response.json();
      return value && typeof value === 'object' && !Array.isArray(value) ? value : fallback;
    } catch (_) {
      return fallback;
    }
  };

  try {
    const [weightRes, spellRes, localeRes] = await Promise.all([
      fetch('data/items-weight.json', { cache: 'force-cache' }).catch(() => null),
      fetch('data/spells-data.json', { cache: 'force-cache' }).catch(() => null),
      loadOfficialLocaleCatalog()
    ]);

    window.AOT_DATA.weights = await readJson(weightRes, {});
    window.AOT_DATA.spells = await readJson(spellRes, {});
    window.AOT_DATA.locales = localeRes && typeof localeRes === 'object' ? localeRes : {};

    // AO_ITEMS'daki isimleri resmi çevirilerle güncelle
    if (window.AO_ITEMS) {
      window.AO_ITEMS.forEach(item => {
        if (window.AOT_DATA.locales[item.id]) item.tr = window.AOT_DATA.locales[item.id];
      });
    }
    console.log('✅ Pipeline Data yüklendi:', Object.keys(window.AOT_DATA.weights).length, 'ağırlık,', Object.keys(window.AOT_DATA.locales).length, 'çeviri,', Object.keys(window.AOT_DATA.spells).length, 'yetenek.');
  } catch(e) {
    console.error('Pipeline data yükleme hatası:', e);
  }
  })();
  return pipelineDataPromise;
}

// ns_setupCallback hatasini kesin olarak cozmek icin
if (typeof globalThis !== 'undefined') {
  globalThis.ns_setupCallback = globalThis.ns_setupCallback || function() {};
}

if (typeof window !== 'undefined' && !window.ns_setupCallback) {
  window.ns_setupCallback = function() {};
}

try {
  if (typeof globalThis !== 'undefined' && !globalThis.ns_setupCallback) {
    globalThis.ns_setupCallback = function() {};
  }
} catch (e) {
  console.warn('ns_setupCallback tanimlama hatasi:', e);
}

async function updateCacheStats() {
  if (window.albionImageCache) {
    try {
      const stats = await window.albionImageCache.getCacheStats();
      const cacheStatsEl = document.getElementById('cacheStats');
      if (cacheStatsEl) {
        cacheStatsEl.innerHTML = `${stats.size}/${stats.maxSize} resim (${stats.usage}%)`;
      }
    } catch (e) {}
  }
}

async function clearImageCache() {
  if (window.albionImageCache) {
    try {
      await window.albionImageCache.clearCache();
      await updateCacheStats();
      const btn = document.getElementById('clearCacheBtn');
      if (btn) {
        const originalText = btn.innerHTML;
        btn.innerHTML = '<i class="fa-solid fa-check mr-1"></i>Temizlendi!';
        btn.classList.add('bg-green-600');
        setTimeout(() => {
          btn.innerHTML = originalText;
          btn.classList.remove('bg-green-600');
        }, 2000);
      }
    } catch (e) {}
  }
}

// window.t / window._ artık yerel i18n motoru (js/i18n.ts) tarafından sağlanır.
// Motor bir nedenden yüklenemezse Türkçe fallback dönen güvenlik ağı.
if (!(window as any).AOTi18n) {
  (window as any).t = function (key: string, fallback?: string) { return fallback || key; };
}

window.AppConfig = {
  server: 'europe',
  theme: 'custom',
  scale: '14px',
  customColors: { bg: '#0a0a0a', accent: '#d4af37', text: '#f5f5f5' }
};

function adjustColorHex(color, amount) {
  let usePound = false;
  if (color[0] == "#") { color = color.slice(1); usePound = true; }
  let num = parseInt(color, 16);
  if (isNaN(num)) return usePound ? "#000000" : "000000";
  let r = (num >> 16) + amount;
  if (r > 255) r = 255; else if (r < 0) r = 0;
  let g = ((num >> 8) & 0x00FF) + amount;
  if (g > 255) g = 255; else if (g < 0) g = 0;
  let b = (num & 0x0000FF) + amount;
  if (b > 255) b = 255; else if (b < 0) b = 0;
  return (usePound ? "#" : "") + (b | (g << 8) | (r << 16)).toString(16).padStart(6, '0');
}

function applyGlobalTheme(themeName, customColors) {
  const root = document.documentElement;
  if (themeName === 'custom' && customColors) {
    root.setAttribute('data-theme', 'custom');
    root.style.setProperty('--bg-900', customColors.bg);
    root.style.setProperty('--bg-800', adjustColorHex(customColors.bg, 15));
    root.style.setProperty('--bg-700', adjustColorHex(customColors.bg, 30));
    root.style.setProperty('--accent', customColors.accent);
    root.style.setProperty('--accent-hover', adjustColorHex(customColors.accent, -20));
    root.style.setProperty('--text-main', customColors.text);
    root.style.setProperty('--text-muted', adjustColorHex(customColors.text, -50));
  }
}

const ALBION_API_ALANLARI: Record<string, string> = {
  europe: 'europe.albion-online-data.com',
  americas: 'west.albion-online-data.com',
  asia: 'east.albion-online-data.com'
};

function getAlbionApiDomain() {
  const srv = String(window.AppConfig?.server || '');
  if (ALBION_API_ALANLARI[srv]) return ALBION_API_ALANLARI[srv];

  // Ayarlar paneli alan adını doğrudan da yazabiliyor; geçerliyse onu kullan.
  const isaretli = (window as any)._albionApiDomain;
  if (typeof isaretli === 'string' && /^(europe|west|east)\.albion-online-data\.com$/.test(isaretli)) {
    return isaretli;
  }
  return ALBION_API_ALANLARI.europe;
}

function parseApiTimestamp(value) {
  if (!value) return 0;
  const raw = String(value).trim();
  const withTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw) ? raw : `${raw}Z`;
  const parsed = Date.parse(withTimezone);
  return Number.isFinite(parsed) ? parsed : 0;
}

let myChartInstance = null;
let globalGoldHistory = [];

function initUpdateCountdown() {
  const el = document.getElementById('updateCountdown');
  if (!el) return;
  const updateTimer = () => {
     const now = new Date();
     const target = new Date();
     target.setUTCHours(24, 0, 0, 0);
     const dist = target.getTime() - now.getTime();
     let h: any = Math.floor((dist % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
     let m: any = Math.floor((dist % (1000 * 60 * 60)) / (1000 * 60));
     let s: any = Math.floor((dist % (1000 * 60)) / 1000);
     h = h < 10 ? '0' + h : h;
     m = m < 10 ? '0' + m : m;
     s = s < 10 ? '0' + s : s;
     el.innerText = h + ':' + m + ':' + s;
  };
  updateTimer();
  setInterval(updateTimer, 1000);
}

function fetchGameActivePlayers() {
  const el = document.getElementById('gameActivePlayers');
  if (!el) return;
  // Albion Online canlı oyuncu sayısı yayımlamıyor; uydurma sayı gösterilmez.
  el.textContent = '—';
  el.title = 'Albion Online canlı oyuncu sayısı yayımlamıyor.';
  const kart = el.parentElement;
  kart?.querySelectorAll('.animate-ping, .bg-green-500').forEach((nokta) => {
    (nokta as HTMLElement).style.display = 'none';
  });
}

let lazyModuleState = new Map();
// Not: Modüller index.html üzerinden doğrudan (eager) yüklenir; üretim derlemesinde
// js/*.js diye bir dosya yoktur (Vite bunları assets/ altına paketler). Eski config
// var olmayan js/crafting.js gibi yolları çekiyordu ve sekmeler "yüklenemedi"
// hatasıyla boş kalıyordu. Artık sadece başlatıcı fonksiyonlar çağrılır.
let lazyModuleConfig = {
  'tab-crafting': { init: 'initCraftingModule', needsItems: true },
  'tab-arbitrage': { init: 'loadArbitrageModule', needsItems: true },
  'tab-ai-build': { init: 'initAiBuildModule', needsItems: true },
  'tab-pvp': { init: 'initPvpModule', needsItems: false }
};
function loadLazyScript(src) {
  const existing = document.querySelector(`script[data-lazy-src="${src}"]`);
  if (existing) return existing.dataset.lazyLoaded === 'true' ? Promise.resolve() : existing._lazyPromise;

  const script = document.createElement('script');
  script.src = src;
  script.dataset.lazySrc = src;
  script._lazyPromise = new Promise<void>((resolve, reject) => {
    script.onload = () => {
      script.dataset.lazyLoaded = 'true';
      resolve();
    };
    script.onerror = () => reject(new Error(`Modül yüklenemedi: ${src}`));
  });
  document.body.appendChild(script);
  return script._lazyPromise;
}
function setLazyModuleState(tabId, loading, error = false) {
  const state = document.getElementById(`${tabId}LazyState`);
  const section = document.getElementById(tabId);
  if (!state || !section) return;
  state.hidden = !loading && !error;
  state.textContent = error
    ? window.t?.('lazy-error', 'Bu bölüm yüklenemedi. Lütfen tekrar deneyin.')
    : window.t?.('lazy-loading', 'Bölüm yükleniyor...');
  section.setAttribute('aria-busy', loading ? 'true' : 'false');
}
async function ensureItemsData() {
  if (!Array.isArray(window.AO_ITEMS)) {
    await loadLazyScript('data/items-loader.js');
    if (window.AO_ITEM_LOADER?.load) await window.AO_ITEM_LOADER.load();
  }
  if (!Array.isArray(window.AO_ITEMS)) throw new Error('Eşya verisi alınamadı');
  await loadPipelineData();
  if (window.AOT_DATA?.locales) {
    window.AO_ITEMS.forEach(item => {
      if (window.AOT_DATA.locales[item.id]) item.tr = window.AOT_DATA.locales[item.id];
    });
  }
  // Seçili dilin eşya adlarını uygula (locales/items-<lang>.json)
  if (window.AOTItemLocales) {
    try {
      await window.AOTItemLocales.load(localStorage.getItem('aot-lang') || 'tr');
      window.AOTItemLocales.apply(window.AO_ITEMS);
    } catch (error) {
      console.warn('Eşya dil paketi uygulanamadı:', error.message);
    }
  }
  await loadLazyScript('data/items-index.js');
  if (!window.AO_ITEM_INDEX?.build) throw new Error('Eşya indeksi başlatılamadı');
  window.AO_ITEM_INDEX.build(window.AO_ITEMS);
  window.dispatchEvent(new Event('items_data_loaded'));
}
async function loadLazyTab(tabId) {
  const config = lazyModuleConfig[tabId];
  if (!config) return;
  if (lazyModuleState.has(tabId)) return lazyModuleState.get(tabId);

  const loadPromise = (async () => {
    setLazyModuleState(tabId, true);
    try {
      if (config.needsItems) await ensureItemsData();
      const init: any = window[config.init];
      if (typeof init !== 'function') throw new Error(`Başlatıcı bulunamadı: ${config.init}`);
      await init();
      if (tabId === 'tab-arbitrage') window.loadArbitrageImagesLazy?.();
      if (tabId === 'tab-pvp') window.loadImagesLazy?.();
      setLazyModuleState(tabId, false);
    } catch (error) {
      console.error(`${tabId} lazy-load hatası:`, error);
      setLazyModuleState(tabId, false, true);
      lazyModuleState.delete(tabId);
    }
  })();

  lazyModuleState.set(tabId, loadPromise);
  return loadPromise;
}

async function initMainApp() {
  try {
    const rootHtml = document.documentElement;
    const globalServerBadge = document.getElementById('globalServerBadge');
    
    try {
      const saved = localStorage.getItem('aot_pnasf_settings');
      if (saved) {
        const parsed = JSON.parse(saved);
        window.AppConfig.server = parsed.server || 'europe';
        window.AppConfig.theme = 'custom';
        window.AppConfig.scale = parsed.scale || '14px';
        if (parsed.customColors) window.AppConfig.customColors = parsed.customColors;
      }
      // Ayarlar paneli ayrı bir anahtar ('aot-server') yazar; o tercih geçerli olsun
      const savedServer = localStorage.getItem('aot-server');
      if (savedServer) window.AppConfig.server = savedServer;
    } catch(e) {}

    window.AppConfig.server = String(window.AppConfig.server || 'europe');
    applyGlobalTheme(window.AppConfig.theme, window.AppConfig.customColors);
    rootHtml.style.fontSize = window.AppConfig.scale;
    if(globalServerBadge) globalServerBadge.innerText = window.AppConfig.server.toUpperCase();

    window.dispatchEvent(new Event('app_settings_loaded'));
    initHomeDashboardAndTicker();
    initUpdateCountdown();
    
    fetchGameActivePlayers();

    const currentLangDisplay = document.getElementById('currentLangDisplay');
    if (currentLangDisplay) currentLangDisplay.innerText = (localStorage.getItem('aot-lang') || 'tr').toUpperCase();

    const tabBtns = document.querySelectorAll('.tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');

    tabBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        tabBtns.forEach(b => {
          b.classList.remove('border-albion-accent', 'text-albion-accent');
          b.classList.add('border-transparent', 'text-gray-400');
        });
        tabContents.forEach(content => {
          content.classList.remove('flex', 'animate-fade-in');
          content.classList.add('hidden');
        });
        btn.classList.add('border-albion-accent', 'text-albion-accent');
        btn.classList.remove('border-transparent', 'text-gray-400');
        const targetId = btn.getAttribute('data-tab');
        const targetContent = document.getElementById(targetId);
        if (targetContent) {
          targetContent.classList.remove('hidden');
          void targetContent.offsetWidth;
          targetContent.classList.add('flex', 'animate-fade-in');
          void loadLazyTab(targetId);
          // Tek sayfa yönlendirmesi: Haritalar/Rehberler/Araçlar da aynı sekme
          // mekanizmasını kullanır; adres çubuğunda paylaşılabilir bağlantı kalır.
          window.dispatchEvent(new CustomEvent('aot:tab-shown', { detail: targetId }));
          try {
            const slug = targetId.replace(/^tab-/, '');
            if (slug !== 'home' && history.replaceState) history.replaceState(null, '', `#${slug}`);
            else if (history.replaceState) history.replaceState(null, '', location.pathname + location.search);
          } catch (_) {}
        }
      });
    });
  } catch (err) {
    console.error('Init error:', err);
  }

  // #haritalar / #maps gibi bağlantılarla doğrudan sekmeye git
  try {
    const hash = (location.hash || '').replace('#', '').toLowerCase();
    if (hash) {
      const map: Record<string, string> = { maps: 'tab-maps', haritalar: 'tab-maps', guides: 'tab-guides', rehberler: 'tab-guides', tools: 'tab-tools', araclar: 'tab-tools' };
      const target = map[hash] || (`tab-${hash}`);
      const btn = document.querySelector(`.tab-btn[data-tab="${target}"]`) as HTMLElement | null;
      if (btn) btn.click();
    }
  } catch (_) {}

  const clearCacheBtn = document.getElementById('clearCacheBtn');
  if (clearCacheBtn) clearCacheBtn.addEventListener('click', clearImageCache);
  updateCacheStats();
  setInterval(() => { if (!document.hidden) updateCacheStats(); }, 30000);

}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initMainApp);
} else {
  initMainApp();
}

// DASHBOARD
let mobileMenuBtn = document.getElementById('mobileMenuBtn');
let navMenu = document.getElementById('navMenu');
mobileMenuBtn?.addEventListener('click', () => {
  navMenu.classList.toggle('hidden');
  navMenu.classList.toggle('flex');
  // Ekran okuyucular menünün açık/kapalı durumunu duysun.
  const acik = !navMenu.classList.contains('hidden');
  mobileMenuBtn.setAttribute('aria-expanded', String(acik));
  mobileMenuBtn.setAttribute('aria-label', acik ? 'Menüyü kapat' : 'Menüyü aç');
});

document.getElementById('brandLogo')?.addEventListener('click', () => {
  const homeBtn = document.querySelector('[data-tab="tab-home"]');
  if(homeBtn) homeBtn.click();
});

async function initHomeDashboardAndTicker() {
  const domain = getAlbionApiDomain();
  let currentPrice = 0;
  let p24 = 0;
  let canliVeri = false;

  try {
    const targetUrl = `https://${domain}/api/v2/stats/gold?count=720`;
    const data = await fetchWithProxies(targetUrl);
    if (data && data.length > 0) {
       canliVeri = true;
       globalGoldHistory = data.reverse(); 
       const len = globalGoldHistory.length;
       currentPrice = globalGoldHistory[len - 1].price;
       if (len > 24) p24 = ((currentPrice - globalGoldHistory[len - 25].price) / globalGoldHistory[len - 25].price) * 100;
    }
  } catch(e) {}

  const staticGoldPrice = document.getElementById('staticGoldPrice');
  const staticGoldBuy = document.getElementById('staticGoldBuy');
  const staticGoldSell = document.getElementById('staticGoldSell');
  const staticGoldChange = document.getElementById('staticGoldChange');
  const premiumCost = document.getElementById('premiumCost30d');

  // Veri alınamadıysa sabit bir fiyat uydurmak yerine boş göster.
  if (!canliVeri) {
    if (staticGoldPrice) {
      staticGoldPrice.textContent = '—';
      staticGoldPrice.title = 'Altın fiyatı verisi şu anda alınamıyor.';
    }
    if (staticGoldBuy) staticGoldBuy.textContent = 'Alış: —';
    if (staticGoldSell) staticGoldSell.textContent = 'Satış: —';
    if (staticGoldChange) staticGoldChange.textContent = '—';
    if (premiumCost) premiumCost.textContent = '—';
    if (document.getElementById('goldStatsChart')) renderChart('daily');
    return;
  }

  if (staticGoldPrice) staticGoldPrice.innerHTML = `<i class="fa-solid fa-coins mr-1 text-yellow-500"></i>${currentPrice.toLocaleString()} 🥈`;
  if (staticGoldBuy) staticGoldBuy.innerText = `Alış: ${(currentPrice - 2).toLocaleString()}`;
  if (staticGoldSell) staticGoldSell.innerText = `Satış: ${(currentPrice + 3).toLocaleString()}`;

  // Premium maliyeti: 30 günlük premium 2.500 altından alınır
  if (premiumCost) premiumCost.innerHTML = `${Math.round(currentPrice * 2500).toLocaleString()} 🥈`;

  if (staticGoldChange) {
     if (p24 > 0) {
        staticGoldChange.innerHTML = `<i class="fa-solid fa-arrow-trend-up text-green-400 mr-1"></i><span class="text-green-400">+${p24.toFixed(2)}%</span>`;
     } else if (p24 < 0) {
        staticGoldChange.innerHTML = `<i class="fa-solid fa-arrow-trend-down text-red-400 mr-1"></i><span class="text-red-400">${p24.toFixed(2)}%</span>`;
     } else {
        staticGoldChange.innerHTML = `<span class="text-gray-400">${p24.toFixed(2)}%</span>`;
     }
  }

  if(document.getElementById('goldStatsChart')) renderChart('daily');
}

// Sunucu değişince altın/fiyat panellerini yenile
window.addEventListener('app_settings_updated', () => {
  try { initHomeDashboardAndTicker(); } catch (_) {}
});

function renderChart(timeframe) {
  const ctx = document.getElementById('goldStatsChart');
  if(!ctx || typeof Chart === 'undefined') return;
  if(myChartInstance) myChartInstance.destroy();

  // Veri yokken uydurma grafik çizmek yerine açıklama göster.
  let bos = document.getElementById('goldChartEmpty') as HTMLElement | null;
  if (!bos) {
    bos = document.createElement('div');
    bos.id = 'goldChartEmpty';
    bos.style.cssText =
      'position:absolute;inset:0;display:none;align-items:center;justify-content:center;' +
      'color:#94a3b8;font-size:13px;text-align:center;padding:16px;';
    ctx.parentElement?.appendChild(bos);
  }
  if (globalGoldHistory.length === 0) {
    if (myChartInstance) { myChartInstance.destroy(); myChartInstance = null; }
    ctx.style.display = 'none';
    bos.textContent = 'Altın fiyatı verisi şu anda alınamıyor.';
    bos.style.display = 'flex';
    return;
  }
  ctx.style.display = '';
  bos.style.display = 'none';

  let sliced = globalGoldHistory;
  if(timeframe === 'daily') sliced = globalGoldHistory.slice(-24);
  else if(timeframe === 'weekly') sliced = globalGoldHistory.slice(-168);

  const labels = sliced.map(d => {
     const date = new Date(d.timestamp);
     if (timeframe === 'daily') return date.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
     return date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
  });
  const dataPoints = sliced.map(d => d.price);

  const isPositive = dataPoints[0] <= dataPoints[dataPoints.length - 1];
  const lineColor = isPositive ? '#4ade80' : '#f87171';
  const bgColor = isPositive ? 'rgba(74, 222, 128, 0.1)' : 'rgba(248, 113, 113, 0.1)';

  myChartInstance = new Chart(ctx, {
     type: 'line',
     data: {
        labels: labels,
        datasets: [{
           label: 'Altın',
           data: dataPoints,
           borderColor: lineColor,
           backgroundColor: bgColor,
           borderWidth: 2,
           pointBackgroundColor: '#0a0a0a',
           pointBorderColor: lineColor,
           pointBorderWidth: 2,
           pointRadius: 3,
           fill: true,
           tension: 0.4
        }]
     },
     options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
           x: { grid: { color: '#334155', tickColor: 'transparent' }, ticks: { color: '#94a3b8', font: { size: 10 } } },
           y: { grid: { color: '#334155' }, ticks: { color: '#94a3b8', font: { size: 10 } } }
        }
     }
  });
}

document.querySelectorAll('#chartTimeframe button').forEach(btn => {
  btn.addEventListener('click', (e) => {
     document.querySelectorAll('#chartTimeframe button').forEach(b => {
       b.classList.remove('bg-albion-accent', 'text-white');
       b.classList.add('text-gray-400');
     });
     e.target.classList.add('bg-albion-accent', 'text-white');
     e.target.classList.remove('text-gray-400');
     renderChart(e.target.getAttribute('data-tf'));
  });
});

let QUALITY_NAMES = {
  1: "Normal",
  2: "İyi",
  3: "Mükemmel",
  4: "Şaheser",
  5: "Efsanevi"
};

function formatItemNameTr(itemId) {
  let tMatch = itemId.match(/^T(\d+)/); 
  let tNum = tMatch ? parseInt(tMatch[1]) : 0;
  let tStr = tMatch ? `T${tMatch[1]}` : '';
  
  let eMatch = itemId.match(/@(\d+)$/);
  let e = eMatch ? `.${eMatch[1]}` : '';
  let b = itemId.replace(/^T\d+_/, '').replace(/@\d+$/, '');
  
  if (itemId === "QUESTITEM_TOKEN_SIPHONED_ENERGY") return "Özümlenmiş Enerji";
  if (itemId === "QUESTITEM_TOKEN_AVALON") return "Avalon Enerjisi";

  // Seçili dilde tam eşya adı varsa doğrudan onu kullan (tier ön eki dump'tan gelir)
  if (window.AOTItemLocales) {
    const localized = window.AOTItemLocales.getName(itemId, null);
    if (localized) return `${localized}${e}`;
  }

  let foundName = b.replace(/_/g, ' ');
  
  if (window.AO_ITEMS) {
      const itemData = window.AO_ITEMS.find(i => i.id === b);
      if (itemData && itemData.tr) foundName = itemData.tr;
  } else if (window.AOT_DATA && window.AOT_DATA.locales && window.AOT_DATA.locales[b]) {
      foundName = window.AOT_DATA.locales[b];
  } else {
      if (foundName.includes('BAG')) foundName = 'Çanta';
      else if (foundName.includes('CAPE')) foundName = 'Pelerin';
      else if (foundName.includes('CLAYMORE')) foundName = 'Claymore';
      else if (foundName.includes('SWORD')) foundName = 'Kılıç';
      else if (foundName.includes('BOW')) foundName = 'Yay';
      else if (foundName.includes('CROSSBOW')) foundName = 'Arbalet';
      else if (foundName.includes('FIRESTAFF')) foundName = 'Ateş Asası';
      else if (foundName.includes('NATURESTAFF')) foundName = 'Doğa Asası';
      else if (foundName.includes('ARMOR PLATE')) foundName = 'Plaka Zırh';
      else if (foundName.includes('ARMOR LEATHER')) foundName = 'Deri Ceket';
      else if (foundName.includes('ARMOR CLOTH')) foundName = 'Kumaş Cüppe';
      else if (foundName.includes('MEAL STEW')) foundName = 'Yahni';
      else if (foundName.includes('MEAL OMELETTE')) foundName = 'Omlet';
      else if (foundName.includes('POTION HEAL')) foundName = 'Can İksiri';
      else if (foundName.includes('MOUNT HORSE')) foundName = 'Binek Atı';
      else if (foundName.includes('MOUNT OX')) foundName = 'Binek Öküzü';
  }
  
  const tierPrefixes = ["Tecrübesiz ", "Acemi ", "Kalfa ", "Ehil ", "Uzman ", "Usta ", "Büyük Usta ", "Büyük usta ", "Yüce "];
  let hasTierPrefix = false;
  
  for (let prefix of tierPrefixes) {
      if (foundName.startsWith(prefix)) {
          foundName = foundName.substring(prefix.length);
          hasTierPrefix = true;
          break;
      }
  }
  
  if (tNum > 0 && hasTierPrefix) {
      let newPrefix = "";
      switch (tNum) {
          case 1: newPrefix = "Tecrübesiz "; break;
          case 2: newPrefix = "Acemi "; break;
          case 3: newPrefix = "Kalfa "; break;
          case 4: newPrefix = "Ehil "; break;
          case 5: newPrefix = "Uzman "; break;
          case 6: newPrefix = "Usta "; break;
          case 7: newPrefix = "Büyük Usta "; break;
          case 8: newPrefix = "Yüce "; break;
      }
      return `${newPrefix}${foundName}${e}`.trim();
  }
  
  if (tNum > 0 && !hasTierPrefix && !foundName.startsWith("T" + tNum)) {
      return `${tStr} ${foundName}${e}`.trim();
  }
  
  return `${foundName}${e}`.trim();
}

async function updateProfitTicker() {
  const ticker = document.getElementById('marketTicker');
  if (!ticker) return;
  
  try {
    const domain = getAlbionApiDomain();
    const baseItems = [
      'BAG','CAPE','2H_CLAYMORE','MAIN_SWORD','MAIN_BOW','2H_BOW',
      'ARMOR_PLATE_SET1','ARMOR_LEATHER_SET1','ARMOR_CLOTH_SET1',
      'HEAD_PLATE_SET1','HEAD_LEATHER_SET1','HEAD_CLOTH_SET1',
      'SHOES_PLATE_SET1','SHOES_LEATHER_SET1','SHOES_CLOTH_SET1',
      'POTION_HEAL','POTION_ENERGY','MEAL_STEW','MEAL_OMELETTE',
      'MOUNT_HORSE','MOUNT_OX'
    ];
    const discoveredItems = (window.AO_ITEMS || [])
      .filter(item => item && item.id && item.tiers?.length)
      .flatMap(item => item.tiers.slice(-3).map(tier => `T${tier}_${item.id}`));
    const itemPool = Array.from(new Set([
      ...discoveredItems,
      ...baseItems.flatMap(base => Array.from({ length: 5 }, (_, index) => `T${index + 4}_${base}`))
    ]));
    for (let i = itemPool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [itemPool[i], itemPool[j]] = [itemPool[j], itemPool[i]];
    }
    const items = itemPool.slice(0, 80).join(',');
    
    const locations = encodeURIComponent('Lymhurst,Bridgewatch,Fort Sterling,Martlock,Thetford,Caerleon,Black Market');
    const url = `https://${domain}/api/v2/stats/prices/${items}.json?locations=${locations}&qualities=1,2,3,4,5`;
    
    const data = await fetchWithProxies(url);
    if (data && data.length > 0) {
      const grouped: any = {};
      const now = Date.now();
      
      data.forEach(d => {
        if (!d.item_id || !d.quality) return;
        const key = `${d.item_id}_${d.quality}`;
        if (!grouped[key]) grouped[key] = { id: d.item_id, quality: d.quality, cities: {}, lastUpdate: 0 };
        
        let s_price = d.sell_price_min || 0;
        let b_price = d.buy_price_max || 0;

        if (d.sell_price_min_date) {
          const t = parseApiTimestamp(d.sell_price_min_date);
          if (now - t > 14400000) s_price = 0; // >4 hours
        }
        if (d.buy_price_max_date) {
          const t = parseApiTimestamp(d.buy_price_max_date);
          if (now - t > 14400000) b_price = 0; // >4 hours
        }

        grouped[key].cities[d.city] = { 
          sell: s_price, 
          buy: b_price,
          timestamp: d.sell_price_min_date
        };
        
        if (d.sell_price_min_date) {
          const updateTime = parseApiTimestamp(d.sell_price_min_date);
          if (updateTime > grouped[key].lastUpdate) grouped[key].lastUpdate = updateTime;
        }
      });
      
      let oppList = [];
      for (const [key, itemData] of Object.entries<any>(grouped)) {
        if (now - itemData.lastUpdate > 14400000) continue; // Skip if overall older than 4 hrs

        const cities = Object.entries<any>(itemData.cities);
        for (const [city1, c1] of cities) {
          if (c1.sell === 0) continue;
          for (const [city2, c2] of cities) {
            if (city1 === city2 || c2.buy === 0) continue;
            // Sadece Ekipmanlar Black Market'e satılabilir!
            if (city2 === 'Black Market') {
              const nonEquipment = ['POTION', 'MEAL', 'MOUNT', 'WOOD', 'ROCK', 'ORE', 'FIBER', 'HIDE'];
              if (nonEquipment.some(nx => itemData.id.includes(nx))) continue;
            }
            const profit = Math.floor(c2.buy * 0.935) - c1.sell;
            if (profit > 1000) {
              oppList.push({ 
                item: itemData.id, 
                quality: itemData.quality,
                from: city1, 
                to: city2, 
                buyPrice: c1.sell, 
                sellPrice: c2.buy, 
                profit, 
                lastUpdate: itemData.lastUpdate 
              });
            }
          }
        }
      }
      
      if (oppList.length > 0) {
        oppList.forEach(o => o.roi = (o.profit / o.buyPrice) * 100);
        oppList.sort((a, b) => b.roi - a.roi);
        const topOpps = oppList.slice(0, 30);

        const marqueeContainer = ticker.parentElement;
        if (marqueeContainer) {
          ticker.style.animationDuration = '150s';
        }

        let html = '';
        topOpps.forEach(opp => {
          const name = formatItemNameTr(opp.item);
          const qName = QUALITY_NAMES[opp.quality] || opp.quality;
          const timeDiff = now - opp.lastUpdate;
          const minutesAgo = Math.floor(timeDiff / 60000);
          const timeText = minutesAgo < 2 ? 'Şimdi' : `${minutesAgo}dk önce`;
          const imgUrl = `https://render.albiononline.com/v1/item/${opp.item}.png?quality=${opp.quality}&size=32`;
          const fallbackUrl = `https://render.albiononline.com/v1/item/${opp.item}.png?size=32`;

          html += `
          <span style="display:inline-flex;align-items:center;margin-right:2rem;background:rgba(212,175,55,0.05);padding:4px 12px;border-radius:8px;border:1px solid rgba(212,175,55,0.2);">
            <img src="${imgUrl}" style="width:24px;height:24px;margin-right:8px;" onerror="if(!this.dataset.fb){this.dataset.fb=1;this.src='${fallbackUrl}';}else{this.style.display='none';}">
            <span class="text-green-400 font-bold mr-1">${name}</span> 
            <span class="text-gray-500 text-[10px] uppercase mr-2">(${qName})</span>
            <span class="text-gray-400">${opp.from}</span> <span class="text-gray-500 mx-1">den al</span> 
            (<span class="text-green-400">${opp.buyPrice.toLocaleString()}</span> 🥈), 
            <span class="text-gray-400 ml-2">${opp.to}</span> <span class="text-gray-500 mx-1">de sat</span> 
            (<span class="text-red-400">${opp.sellPrice.toLocaleString()}</span> 🥈) 
            <span class="mx-2 text-gray-500">=</span> 
            <span class="text-yellow-400 font-black">+${opp.profit.toLocaleString()}</span> 🥈 kâr! 
            <span class="text-gray-500 ml-2 text-[10px]">[${timeText}]</span>
          </span>`;
        });
        
        ticker.innerHTML = html;
      } else {
        ticker.innerHTML = '<span class="text-gray-400">Son 4 saat içinde yüksek kârlı canlı fırsat bulunamadı. Lütfen bekleyin...</span>';
      }
    } else {
      ticker.innerHTML = '<span class="text-gray-400">Piyasa verileri yükleniyor...</span>';
    }
  } catch (e) {
    console.error('Ticker hatası:', e);
    ticker.innerHTML = '<span class="text-gray-400">Veriler yükleniyor...</span>';
  }
}

// Only start the ticker if we're on the dashboard
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    updateProfitTicker();
    setInterval(() => { if (!document.hidden) updateProfitTicker(); }, 150000);
  });
} else {
  updateProfitTicker();
  setInterval(() => { if (!document.hidden) updateProfitTicker(); }, 150000);
}

// --- Modül dönüşümü: üst düzey semboller window üzerinden paylaşılır ---
declare global {
  var pipelineDataPromise: any;
  var loadOfficialLocaleCatalog: any;
  var loadPipelineData: any;
  var updateCacheStats: any;
  var clearImageCache: any;
  var adjustColorHex: any;
  var applyGlobalTheme: any;
  var getAlbionApiDomain: any;
  var parseApiTimestamp: any;
  var myChartInstance: any;
  var globalGoldHistory: any;
  var initUpdateCountdown: any;
  var fetchGameActivePlayers: any;
  var lazyModuleState: any;
  var lazyModuleConfig: any;
  var loadLazyScript: any;
  var setLazyModuleState: any;
  var ensureItemsData: any;
  var loadLazyTab: any;
  var initMainApp: any;
  var mobileMenuBtn: any;
  var navMenu: any;
  var initHomeDashboardAndTicker: any;
  var renderChart: any;
  var QUALITY_NAMES: any;
  var formatItemNameTr: any;
  var updateProfitTicker: any;
}

let loadOfficialLocaleCatalog_windowOverride: any;
let loadPipelineData_windowOverride: any;
let updateCacheStats_windowOverride: any;
let clearImageCache_windowOverride: any;
let adjustColorHex_windowOverride: any;
let applyGlobalTheme_windowOverride: any;
let getAlbionApiDomain_windowOverride: any;
let parseApiTimestamp_windowOverride: any;
let initUpdateCountdown_windowOverride: any;
let fetchGameActivePlayers_windowOverride: any;
let loadLazyScript_windowOverride: any;
let setLazyModuleState_windowOverride: any;
let ensureItemsData_windowOverride: any;
let loadLazyTab_windowOverride: any;
let initMainApp_windowOverride: any;
let initHomeDashboardAndTicker_windowOverride: any;
let renderChart_windowOverride: any;
let formatItemNameTr_windowOverride: any;
let updateProfitTicker_windowOverride: any;

Object.defineProperty(window, 'pipelineDataPromise', {
  get: () => pipelineDataPromise,
  set: (value) => { pipelineDataPromise = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'loadOfficialLocaleCatalog', {
  get: () => (loadOfficialLocaleCatalog_windowOverride !== undefined ? loadOfficialLocaleCatalog_windowOverride : loadOfficialLocaleCatalog),
  set: (value) => { loadOfficialLocaleCatalog_windowOverride = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'loadPipelineData', {
  get: () => (loadPipelineData_windowOverride !== undefined ? loadPipelineData_windowOverride : loadPipelineData),
  set: (value) => { loadPipelineData_windowOverride = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'updateCacheStats', {
  get: () => (updateCacheStats_windowOverride !== undefined ? updateCacheStats_windowOverride : updateCacheStats),
  set: (value) => { updateCacheStats_windowOverride = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'clearImageCache', {
  get: () => (clearImageCache_windowOverride !== undefined ? clearImageCache_windowOverride : clearImageCache),
  set: (value) => { clearImageCache_windowOverride = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'adjustColorHex', {
  get: () => (adjustColorHex_windowOverride !== undefined ? adjustColorHex_windowOverride : adjustColorHex),
  set: (value) => { adjustColorHex_windowOverride = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'applyGlobalTheme', {
  get: () => (applyGlobalTheme_windowOverride !== undefined ? applyGlobalTheme_windowOverride : applyGlobalTheme),
  set: (value) => { applyGlobalTheme_windowOverride = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'getAlbionApiDomain', {
  get: () => (getAlbionApiDomain_windowOverride !== undefined ? getAlbionApiDomain_windowOverride : getAlbionApiDomain),
  set: (value) => { getAlbionApiDomain_windowOverride = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'parseApiTimestamp', {
  get: () => (parseApiTimestamp_windowOverride !== undefined ? parseApiTimestamp_windowOverride : parseApiTimestamp),
  set: (value) => { parseApiTimestamp_windowOverride = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'myChartInstance', {
  get: () => myChartInstance,
  set: (value) => { myChartInstance = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'globalGoldHistory', {
  get: () => globalGoldHistory,
  set: (value) => { globalGoldHistory = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'initUpdateCountdown', {
  get: () => (initUpdateCountdown_windowOverride !== undefined ? initUpdateCountdown_windowOverride : initUpdateCountdown),
  set: (value) => { initUpdateCountdown_windowOverride = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'fetchGameActivePlayers', {
  get: () => (fetchGameActivePlayers_windowOverride !== undefined ? fetchGameActivePlayers_windowOverride : fetchGameActivePlayers),
  set: (value) => { fetchGameActivePlayers_windowOverride = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'lazyModuleState', {
  get: () => lazyModuleState,
  set: (value) => { lazyModuleState = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'lazyModuleConfig', {
  get: () => lazyModuleConfig,
  set: (value) => { lazyModuleConfig = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'loadLazyScript', {
  get: () => (loadLazyScript_windowOverride !== undefined ? loadLazyScript_windowOverride : loadLazyScript),
  set: (value) => { loadLazyScript_windowOverride = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'setLazyModuleState', {
  get: () => (setLazyModuleState_windowOverride !== undefined ? setLazyModuleState_windowOverride : setLazyModuleState),
  set: (value) => { setLazyModuleState_windowOverride = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'ensureItemsData', {
  get: () => (ensureItemsData_windowOverride !== undefined ? ensureItemsData_windowOverride : ensureItemsData),
  set: (value) => { ensureItemsData_windowOverride = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'loadLazyTab', {
  get: () => (loadLazyTab_windowOverride !== undefined ? loadLazyTab_windowOverride : loadLazyTab),
  set: (value) => { loadLazyTab_windowOverride = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'initMainApp', {
  get: () => (initMainApp_windowOverride !== undefined ? initMainApp_windowOverride : initMainApp),
  set: (value) => { initMainApp_windowOverride = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'mobileMenuBtn', {
  get: () => mobileMenuBtn,
  set: (value) => { mobileMenuBtn = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'navMenu', {
  get: () => navMenu,
  set: (value) => { navMenu = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'initHomeDashboardAndTicker', {
  get: () => (initHomeDashboardAndTicker_windowOverride !== undefined ? initHomeDashboardAndTicker_windowOverride : initHomeDashboardAndTicker),
  set: (value) => { initHomeDashboardAndTicker_windowOverride = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'renderChart', {
  get: () => (renderChart_windowOverride !== undefined ? renderChart_windowOverride : renderChart),
  set: (value) => { renderChart_windowOverride = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'QUALITY_NAMES', {
  get: () => QUALITY_NAMES,
  set: (value) => { QUALITY_NAMES = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'formatItemNameTr', {
  get: () => (formatItemNameTr_windowOverride !== undefined ? formatItemNameTr_windowOverride : formatItemNameTr),
  set: (value) => { formatItemNameTr_windowOverride = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'updateProfitTicker', {
  get: () => (updateProfitTicker_windowOverride !== undefined ? updateProfitTicker_windowOverride : updateProfitTicker),
  set: (value) => { updateProfitTicker_windowOverride = value; },
  configurable: true, enumerable: true });

export {};
