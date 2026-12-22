// AoT-PNASF — Settings Panel (GitHub repo'dan uyarlandı)
// Yan çekmecer (drawer) formatında ayarlar paneli

import { APP_VERSION, BUILD_COMMIT, BUILD_DATE, BUILD_SOURCE, getPlatformBilgisi, surumOzeti } from './app-info';
import { escapeHtml } from './dom-utils';
import { guncellemeKontrolEt, guncellemeUygula, type GuncellemeDurumu } from './update-check';

// ─── TEMALAR ─────────────────────────────────────────────
let SP_THEMES = {
  'obsidian-gold': { name: 'Obsidian Gold', icon: '⚜', bg: '#0a0a0a', nav: '#141414', accent: '#d4af37', border: '#262626', text: '#f5f5f5', muted: '#a3a3a3', ai: '#00d4aa' },
  'void-purple':   { name: 'Void Purple',   icon: '🔮', bg: '#0d001a', nav: '#1a0033', accent: '#9d00ff', border: '#2a004d', text: '#f3e8ff', muted: '#d8b4fe', ai: '#00d4aa' },
  'blood-moon':    { name: 'Blood Moon',    icon: '🌑', bg: '#120000', nav: '#240000', accent: '#ff1a1a', border: '#3a0000', text: '#fee2e2', muted: '#fca5a5', ai: '#ff6b6b' },
  'arctic-cyan':   { name: 'Arctic Cyan',   icon: '❄', bg: '#000b14', nav: '#001729', accent: '#00e6ff', border: '#002540', text: '#e0f2fe', muted: '#7dd3fc', ai: '#00d4aa' },
  'forest-keeper': { name: 'Forest Keeper', icon: '🌿', bg: '#001205', nav: '#00240a', accent: '#00ff40', border: '#003810', text: '#dcfce7', muted: '#86efac', ai: '#00d4aa' },
  'amber-fire':    { name: 'Amber Fire',    icon: '🔥', bg: '#140800', nav: '#291000', accent: '#ff8800', border: '#401a00', text: '#ffedd5', muted: '#fdba74', ai: '#ffd700' },
  'silver-knight': { name: 'Silver Knight', icon: '🛡', bg: '#14161a', nav: '#22252a', accent: '#c0c0c0', border: '#33373e', text: '#f8fafc', muted: '#cbd5e1', ai: '#00d4aa' },
  'neon-nexus':    { name: 'Neon Nexus',    icon: '⚡', bg: '#050014', nav: '#0a0029', accent: '#ff00ff', border: '#140052', text: '#fae8ff', muted: '#f0abfc', ai: '#00ffff' },
  'custom':        { name: 'Özel Tema',     icon: '✦', bg: '#0a0a0a', nav: '#141414', accent: '#d4af37', border: '#262626', text: '#f5f5f5', muted: '#a3a3a3', ai: '#00d4aa' }
};

// ─── TEMA UYGULA ─────────────────────────────────────────
function applyTheme(key) {
  const t = SP_THEMES[key] || SP_THEMES['obsidian-gold'];
  const root = document.documentElement;
  root.setAttribute('data-theme', key);
  root.style.setProperty('--bg-900', t.bg);
  root.style.setProperty('--bg-800', t.nav);
  root.style.setProperty('--bg-700', t.border);
  root.style.setProperty('--accent', t.accent);
  root.style.setProperty('--accent-hover', adjustColor(t.accent, -20));
  root.style.setProperty('--text-main', t.text);
  root.style.setProperty('--text-muted', t.muted);
  // RGB değeri için
  const rgb = hexToRgb(t.accent);
  if (rgb) root.style.setProperty('--accent-rgb', `${rgb.r}, ${rgb.g}, ${rgb.b}`);
  localStorage.setItem('aot-theme', key);
}

function hexToRgb(hex) {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result ? { r: parseInt(result[1],16), g: parseInt(result[2],16), b: parseInt(result[3],16) } : null;
}

function adjustColor(hex, amount) {
  const num = parseInt(hex.replace('#',''), 16);
  const r = Math.min(255, Math.max(0, (num >> 16) + amount));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 0xff) + amount));
  const b = Math.min(255, Math.max(0, (num & 0xff) + amount));
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

// ─── PANEL OLUŞTUR ───────────────────────────────────────
function buildSettingsPanel() {
  if (document.getElementById('spPanel')) return;

  const currentTheme = localStorage.getItem('aot-theme') || 'obsidian-gold';
  let currentLang = localStorage.getItem('aot-lang') || 'tr';
  if (currentLang === 'ko') currentLang = 'kr';
  const currentServer = localStorage.getItem('aot-server') || 'europe';

  // Dil adları yerel i18n motorundan gelir (js/i18n.ts)
  const langName = (key, fallback) => (window.t ? window.t(key, fallback) : fallback);

  const langs = {
    tr: { flag: '🇹🇷', name: window.t('settings-langTr', 'Türkçe'), native: 'Türkçe' },
    en: { flag: '🇬🇧', name: window.t('settings-langEn', 'İngilizce'), native: 'English' },
    ru: { flag: '🇷🇺', name: window.t('settings-langRu', 'Rusça'), native: 'Русский' },
    de: { flag: '🇩🇪', name: window.t('settings-langDe', 'Almanca'), native: 'Deutsch' },
    fr: { flag: '🇫🇷', name: window.t('settings-langFr', 'Fransızca'), native: 'Français' },
    pl: { flag: '🇵🇱', name: window.t('settings-langPl', 'Lehçe'), native: 'Polski' },
    pt: { flag: '🇵🇹', name: window.t('settings-langPt', 'Portekizce'), native: 'Português' },
    es: { flag: '🇪🇸', name: window.t('settings-langEs', 'İspanyolca'), native: 'Español' },
    kr: { flag: '🇰🇷', name: window.t('settings-langKr', 'Korece'), native: '한국어' },
    it: { flag: '🇮🇹', name: langName('settings-langIt', 'İtalyanca'), native: 'Italiano' },
    ja: { flag: '🇯🇵', name: langName('settings-langJa', 'Japonca'), native: '日本語' },
    zh: { flag: '🇨🇳', name: langName('settings-langZh', 'Çince'), native: '中文' },
    id: { flag: '🇮🇩', name: langName('settings-langId', 'Endonezce'), native: 'Bahasa Indonesia' },
    ar: { flag: '🇸🇦', name: langName('settings-langAr', 'Arapça'), native: 'العربية' }
  };

  const servers = {
    europe: { label: '🌍 Avrupa (EU)', domain: 'europe.albion-online-data.com' },
    americas: { label: '🌎 Amerika (NA)', domain: 'west.albion-online-data.com' },
    asia: { label: '🌏 Asya', domain: 'east.albion-online-data.com' }
  };

  const panel = document.createElement('div');
  panel.id = 'spPanel';
  panel.innerHTML = `
    <div class="sp-overlay" id="spOverlay" onclick="closeSettingsPanel()"></div>
    <div class="sp-drawer" id="spDrawer">
      
      <!-- Başlık -->
      <div class="sp-head">
        <span class="sp-title">⚙ <span data-i18n="settings-title">Ayarlar</span></span>
        <button class="sp-close" onclick="closeSettingsPanel()">✕</button>
      </div>

      <!-- Önizleme -->
      <div class="sp-section">
        <div class="sp-label">👁 <span class="sp-acc" data-i18n="settings-livePreview">Canlı Önizleme</span></div>
        <div class="sp-preview" id="spPreview">
          <div class="spv-nav" id="spvNav">
            <span class="spv-logo">AoT<span class="spv-sep"> — </span>PNASF <span class="spv-badge" id="spvBadge">AI</span></span>
            <span class="spv-ai" id="spvAi">● AI Aktif</span>
          </div>
          <div class="spv-body" id="spvBody">
            <div class="spv-title" id="spvTitle">AoT — PNASF</div>
            <div class="spv-sub">Market · Crafting · Build · PvP</div>
            <div class="spv-search">🔍 Eşya ara...</div>
          </div>
          <div class="spv-stats" id="spvStats">
            <div class="spv-stat"><span class="spv-num" id="spvN1">1.847</span><span class="spv-lbl">Eşya</span></div>
            <div class="spv-stat"><span class="spv-num" id="spvN2">3</span><span class="spv-lbl">Sunucu</span></div>
            <div class="spv-stat"><span class="spv-num spv-ai-num" id="spvN3">CANLI</span><span class="spv-lbl">AI Feed</span></div>
          </div>
        </div>
      </div>

      <!-- Temalar -->
      <div class="sp-section">
        <div class="sp-label">🎨 <span class="sp-acc" data-i18n="settings-themeSelection">Tema Seçimi</span></div>
        <div class="sp-theme-grid" id="spThemeGrid">
          ${Object.entries<any>(SP_THEMES).map(([key, t]) => `
          <div class="sp-tc ${currentTheme === key ? 'active' : ''}" data-theme="${key}" onclick="selectSpTheme('${key}')">
            <div class="sp-tc-prev" style="background:${t.bg}">
              <div class="sp-tc-bar" style="background:${t.accent}"></div>
              <div class="sp-tc-bar2" style="background:${t.accent}88"></div>
              <div class="sp-tc-bar3" style="background:${t.border}"></div>
              <div class="sp-tc-dots">
                <div class="sp-tc-dot" style="background:${t.accent}"></div>
                <div class="sp-tc-dot" style="background:${t.ai}"></div>
              </div>
            </div>
            <div class="sp-tc-foot" style="background:${t.nav}">
              <div class="sp-tc-name" style="color:${t.accent}">${t.icon} ${t.name}</div>
            </div>
          </div>`).join('')}
        </div>
      </div>

      <!-- Özel Renk Seçici (Color Wheel) -->
      <div class="sp-section" id="spCustomEditor" style="display:none">
        <div class="sp-label">✦ <span class="sp-acc">ÖZEL TEMA EDİTÖRÜ</span></div>
        <div style="display:flex; gap:15px; margin-bottom:10px;">
          
          <!-- Sol: Wheel ve Presetler -->
          <div style="flex:1; display:flex; flex-direction:column; align-items:center;">
            <div style="font-size:10px; color:var(--text-muted); margin-bottom:8px; text-transform:uppercase;">Vurgu Rengi</div>
            <div id="spColorWheel"></div>
            
            <div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:6px; margin-top:12px; margin-bottom:10px;" id="spColorPresets">
              ${['#d4af37','#9d00ff','#ff1a1a','#00e6ff','#00ff40','#ff8800','#c0c0c0','#ff00ff','#00d4aa','#ffb84d','#4da6ff','#ff4d4d'].map(c => 
                `<div class="sp-preset-color" style="width:18px;height:18px;border-radius:50%;background:${c};cursor:pointer;border:2px solid #333;" onclick="setSpCustomColor('${c}')"></div>`
              ).join('')}
            </div>
            
            <div style="display:flex; align-items:center; background:#111; border:1px solid #333; border-radius:4px; padding:2px 6px;">
               <span style="color:#666; font-size:12px; margin-right:4px;">#</span>
               <input type="text" id="spHexInput" value="d4af37" style="background:transparent; border:none; color:#fff; width:60px; font-size:12px; outline:none; text-align:center;" onchange="setSpCustomColor(this.value)">
            </div>
          </div>
          
          <!-- Sağ: Sliderlar ve Butonlar -->
          <div style="flex:1; display:flex; flex-direction:column; justify-content:flex-start;">
            <div style="margin-bottom:15px;">
              <div style="display:flex; justify-content:space-between; font-size:10px; color:var(--text-muted); margin-bottom:4px;">
                <span>Arka plan parlaklığı</span>
                <span id="spBgVal">5%</span>
              </div>
              <input type="range" id="spBgSlider" min="0" max="20" value="5" style="width:100%; accent-color:var(--accent);" oninput="onSpCustomSlidersChange()">
            </div>
            
            <div style="margin-bottom:15px;">
              <div style="display:flex; justify-content:space-between; font-size:10px; color:var(--text-muted); margin-bottom:4px;">
                <span>Renk doygunluğu</span>
                <span id="spTextVal">80%</span>
              </div>
              <input type="range" id="spTextSlider" min="0" max="100" value="80" style="width:100%; accent-color:var(--accent);" oninput="onSpCustomSlidersChange()">
              <div style="display:flex; justify-content:space-between; font-size:9px; color:#666; margin-top:2px;">
                 <span>Soluk</span><span>Yoğunluk</span><span>Canlı</span>
              </div>
            </div>
            
            <div style="display:flex; gap:6px; margin-top:auto;">
              <button class="sp-btn-secondary" style="flex:1; padding:6px; font-size:11px;" onclick="resetSpCustom()">Sıfırla</button>
              <button class="sp-btn-primary" style="flex:2; padding:6px; font-size:11px;" id="spSaveCustomBtn" onclick="saveSpCustom(event)">✓ Kaydet</button>
            </div>
          </div>
          
        </div>
      </div>

      <!-- Dil -->
      <div class="sp-section">
        <div class="sp-label">🌐 <span class="sp-acc" data-i18n="settings-languageSelection">Dil Seçimi</span></div>
        <div class="sp-lang-grid">
          ${Object.entries<any>(langs).map(([key, l]) => `
          <div class="sp-lang-btn ${currentLang === key ? 'active' : ''}" data-lang="${key}" onclick="selectSpLang('${key}')">
            <span class="sp-lang-flag">${l.flag}</span>
            <div><span class="sp-lang-name">${l.name}</span><span class="sp-lang-native">${l.native}</span></div>
          </div>`).join('')}
        </div>
      </div>

      <!-- Sunucu -->
      <div class="sp-section">
        <div class="sp-label">🌍 <span class="sp-acc" data-i18n="settings-serverSelection">Sunucu Tercihi</span></div>
        <div class="sp-srv-row">
          ${Object.entries<any>(servers).map(([key, s]) => `
          <div class="sp-srv-btn ${currentServer === key ? 'active' : ''}" data-server="${key}" onclick="selectSpServer('${key}')">
            <span class="sp-srv-dot"></span>${s.label}
          </div>`).join('')}
        </div>
      </div>

      <!-- Metin Boyutu -->
      <div class="sp-section">
        <div class="sp-label">🔤 <span class="sp-acc" data-i18n="settings-textSize">Metin Boyutu</span></div>
        <div class="sp-srv-row">
          ${['12px','13px','14px','15px','16px'].map(sz => `
          <div class="sp-srv-btn ${(localStorage.getItem('aot-fontsize')||'14px') === sz ? 'active' : ''}" data-fontsize="${sz}" onclick="selectSpFontSize('${sz}')">
            <span style="font-size:${sz}">${sz}</span>
          </div>`).join('')}
        </div>
      </div>


      <!-- Önbellek -->
      <div class="sp-section">
        <div class="sp-label">🗂 <span class="sp-acc" data-i18n="settings-cacheManagement">Önbellek Yönetimi</span></div>
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <div style="font-size:11px;color:var(--text-muted)" id="spCacheInfo">Yükleniyor...</div>
          <button class="sp-btn-danger" onclick="clearSpCache()"><i class="fa-solid fa-trash mr-1"></i> Temizle</button>
        </div>
      </div>

      <!-- Veri Tazeliği -->
      <div class="sp-section">
        <div class="sp-label">🩺 <span class="sp-acc" data-i18n="settings-dataFreshness">Veri Tazeliği</span></div>
        <div id="spFeedHealth" style="font-size:11px;color:var(--text-muted);line-height:1.9">Yükleniyor...</div>
      </div>

      <!-- Hakkında -->
      <div class="sp-section">
        <div class="sp-label">ℹ <span class="sp-acc">Hakkında</span></div>
        <div style="font-size:11px;color:var(--text-muted);line-height:1.9">
          <div style="display:flex;justify-content:space-between;gap:10px;"><span>Sürüm</span><strong id="spVersion" style="color:var(--text-main)">—</strong></div>
          <div style="display:flex;justify-content:space-between;gap:10px;"><span>Derleme</span><strong id="spCommit" style="color:var(--text-main);font-family:ui-monospace,monospace">—</strong></div>
          <div style="display:flex;justify-content:space-between;gap:10px;"><span>Tarih</span><strong id="spBuildDate" style="color:var(--text-main)">—</strong></div>
          <div style="display:flex;justify-content:space-between;gap:10px;"><span>Ortam</span><strong id="spPlatform" style="color:var(--text-main)">—</strong></div>
          <div id="spPlatformDetail" style="font-size:10px;color:#666;margin-top:2px"></div>
          <button type="button" id="spCopyVersion" class="sp-btn-secondary" style="margin-top:8px;width:100%;padding:6px;font-size:11px;">Sürüm bilgisini kopyala</button>

          <!-- Güncelleme denetimi -->
          <div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--bg-700);">
            <div style="display:flex;align-items:center;gap:6px;">
              <button type="button" id="spCheckUpdates" class="sp-btn-secondary" style="flex:1;padding:6px;font-size:11px;">⟳ Güncellemeleri denetle</button>
              <button type="button" id="spApplyUpdate" class="sp-btn-primary" style="display:none;flex:0 0 auto;padding:6px 12px;font-size:11px;">Güncelle</button>
            </div>
            <div id="spUpdateStatus" role="status" aria-live="polite" style="font-size:10px;color:var(--text-muted);margin-top:6px;line-height:1.6;">Güncellemeler denetleniyor…</div>
            <div id="spUpdateNotes" style="display:none;font-size:10px;color:var(--text-muted);margin-top:6px;max-height:120px;overflow:auto;white-space:pre-wrap;line-height:1.6;"></div>
          </div>
        </div>
      </div>

      <!-- Yapay Zeka (Ücretsiz Gemini BYOK + Yerel Veri Motoru) -->
      <div class="sp-section">
        <div class="sp-label">🤖 <span class="sp-acc">Yapay Zeka (AI)</span></div>
        <div style="font-size:11px;color:var(--text-muted);line-height:1.5;margin-bottom:8px;">
          Varsayılan: <strong id="spAiMode" style="color:var(--text-main)">Yerel Veri Motoru (Ücretsiz)</strong> — anahtar gerekmeden topluluk build'leri, meta ve piyasa fırsatlarıyla çalışır.
          İsterseniz <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener" style="color:var(--accent);text-decoration:underline;">Google AI Studio</a>'dan aldığınız ücretsiz Gemini anahtarını girebilirsiniz (yalnızca tarayıcınızda saklanır).
        </div>
        <div style="display:flex;flex-direction:column;gap:6px;">
          <input type="password" id="spGeminiKey" placeholder="Gemini API anahtarı (AIza...)" autocomplete="off"
            style="width:100%;background:#111;border:1px solid #333;border-radius:6px;padding:7px 9px;color:#fff;font-size:11.5px;outline:none;box-sizing:border-box;">
          <select id="spGeminiModel" aria-label="Gemini modeli"
            style="width:100%;background:#111;border:1px solid #333;border-radius:6px;padding:6px 8px;color:#fff;font-size:11.5px;outline:none;">
            <option value="gemini-2.5-flash">gemini-2.5-flash (Önerilen · Ücretsiz)</option>
            <option value="gemini-2.0-flash">gemini-2.0-flash (Hızlı · Ücretsiz)</option>
          </select>
          <div style="display:flex;gap:6px;">
            <button type="button" id="spAiSave" class="sp-btn-primary" style="flex:1;padding:6px;font-size:11px;">Kaydet</button>
            <button type="button" id="spAiTest" class="sp-btn-secondary" style="flex:1;padding:6px;font-size:11px;">Test et</button>
            <button type="button" id="spAiClear" class="sp-btn-secondary" style="padding:6px 10px;font-size:11px;" title="Anahtarı temizle">Sil</button>
          </div>
          <div id="spAiStatus" role="status" aria-live="polite" style="font-size:10px;color:var(--text-muted);line-height:1.5;"></div>
        </div>
      </div>

    </div>
  `;
  document.body.appendChild(panel);

  // iro.js Color Wheel Başlatma
  if (window.iro) {
    window.spColorPicker = new window.iro.ColorPicker("#spColorWheel", {
      width: 120,
      color: "#d4af37",
      borderWidth: 1,
      borderColor: "#333",
      layout: [ { component: window.iro.ui.Wheel } ]
    });
    
    window.spColorPicker.on('color:change', function(color) {
      const hexEl = document.getElementById('spHexInput');
      if (hexEl) hexEl.value = color.hexString.replace('#', '');
      onSpCustomSlidersChange(color.hexString);
    });
  }

  // Sürüm bilgisi (derleme anında gömülü) — hata bildiriminde kullanılabilir
  doldurSurumBilgisi();
  guncellemeBolumuKur();
  kurAiBolumu();

  // Önizlemeyi güncelle
  updateSpPreview(currentTheme);
  // Cache bilgisini yükle
  updateSpCacheInfo();
  // Kaydedilmiş custom temayı yükle
  loadSpCustomTheme();
}

// ─── PANEL AÇ/KAPAT ─────────────────────────────────────
function openSettingsPanel() {
  if (!document.getElementById('spPanel')) buildSettingsPanel();
  document.getElementById('spOverlay').style.display = 'block';
  document.getElementById('spDrawer').classList.add('open');
  void updateSpFeedHealth();
}

function closeSettingsPanel() {
  const drawer = document.getElementById('spDrawer');
  const overlay = document.getElementById('spOverlay');
  if (drawer) drawer.classList.remove('open');
  if (overlay) overlay.style.display = 'none';
}

// ─── SÜRÜM BİLGİSİ ───────────────────────────────────────
function doldurSurumBilgisi() {
  const yaz = (id: string, metin: string) => {
    const el = document.getElementById(id);
    if (el) el.textContent = metin;
  };
  const platform = getPlatformBilgisi();
  yaz('spVersion', `v${APP_VERSION}${BUILD_SOURCE === 'ci' ? '' : ' · yerel derleme'}`);
  yaz('spCommit', BUILD_COMMIT);
  yaz('spBuildDate', BUILD_DATE);
  yaz('spPlatform', platform.etiket);
  yaz('spPlatformDetail', platform.ayrinti);

  const btn = document.getElementById('spCopyVersion') as HTMLButtonElement | null;
  btn?.addEventListener('click', async () => {
    const metin = surumOzeti();
    try {
      await navigator.clipboard.writeText(metin);
      btn.textContent = 'Kopyalandı ✓';
      setTimeout(() => { btn.textContent = 'Sürüm bilgisini kopyala'; }, 1600);
    } catch {
      btn.textContent = metin;
    }
  });
}

// ─── YAPAY ZEKA AYARLARI (BYOK GEMINI) ───────────────────
function kurAiBolumu() {
  const keyInput = document.getElementById('spGeminiKey') as HTMLInputElement | null;
  const modelSel = document.getElementById('spGeminiModel') as HTMLSelectElement | null;
  const modeEl = document.getElementById('spAiMode');
  const statusEl = document.getElementById('spAiStatus');
  const saveBtn = document.getElementById('spAiSave') as HTMLButtonElement | null;
  const testBtn = document.getElementById('spAiTest') as HTMLButtonElement | null;
  const clearBtn = document.getElementById('spAiClear') as HTMLButtonElement | null;
  const ai = (window as any).AOT_AI;
  if (!ai || !keyInput || !modelSel) return;

  const refresh = () => {
    const cfg = ai.getConfig();
    keyInput.value = cfg.apiKey || '';
    modelSel.value = cfg.model || ai.defaultModel;
    if (modeEl) modeEl.textContent = ai.getModeLabel();
  };
  refresh();

  saveBtn?.addEventListener('click', () => {
    ai.saveConfig(keyInput.value, modelSel.value);
    refresh();
    if (statusEl) {
      statusEl.style.color = '#00d4aa';
      statusEl.textContent = keyInput.value.trim()
        ? 'Kaydedildi. Artık canlı Gemini API kullanılacak.'
        : 'Anahtar boş — ücretsiz yerel veri motoruna geçildi.';
    }
  });

  clearBtn?.addEventListener('click', () => {
    keyInput.value = '';
    ai.saveConfig('', modelSel.value);
    refresh();
    if (statusEl) {
      statusEl.style.color = '';
      statusEl.textContent = 'Anahtar silindi. Yerel veri motoru aktif.';
    }
  });

  testBtn?.addEventListener('click', async () => {
    ai.saveConfig(keyInput.value, modelSel.value);
    refresh();
    if (statusEl) { statusEl.style.color = ''; statusEl.textContent = 'Bağlantı test ediliyor…'; }
    const res = await ai.testConnection();
    if (statusEl) {
      statusEl.style.color = res.ok ? '#00d4aa' : '#ff6b6b';
      statusEl.textContent = res.message;
    }
  });
}

// ─── GÜNCELLEME DENETİMİ ─────────────────────────────────
function guncellemeBolumuKur() {
  const denetleBtn = document.getElementById('spCheckUpdates') as HTMLButtonElement | null;
  const uygulaBtn = document.getElementById('spApplyUpdate') as HTMLButtonElement | null;
  const durumEl = document.getElementById('spUpdateStatus');
  const notEl = document.getElementById('spUpdateNotes');
  if (!denetleBtn || !uygulaBtn || !durumEl || !notEl) return;

  let sonDurum: GuncellemeDurumu | null = null;
  let mesgul = false;

  const saat = (zaman: number) =>
    new Date(zaman).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });

  const ciz = () => {
    if (!sonDurum) return;
    const durum = sonDurum;
    notEl.textContent = durum.notlar || '';
    notEl.style.display = durum.notlar ? 'block' : 'none';

    if (durum.durum === 'yeni' && durum.son) {
      const indirilebilir = Boolean(durum.indirme && durum.dogrulama);
      durumEl.textContent = indirilebilir
        ? `Yeni sürüm: v${durum.son} (kurulu v${durum.kurulu}). Kurulum dosyası indirilip SHA-256 ile doğrulanacak.`
        : `Yeni sürüm: v${durum.son} (kurulu v${durum.kurulu}). Açılan sayfadan indirebilirsiniz.`;
      uygulaBtn.textContent = indirilebilir ? 'Güncelle' : 'İndir';
      uygulaBtn.style.display = 'inline-block';
      return;
    }

    uygulaBtn.style.display = 'none';
    if (durum.durum === 'guncel') {
      durumEl.textContent = `Güncel — v${durum.kurulu} en son sürüm. Son kontrol: ${saat(durum.zaman)}`;
    } else {
      durumEl.textContent = durum.mesaj || 'Sürüm bilgisi alınamadı.';
    }
  };

  const denetle = async (zorla: boolean) => {
    if (mesgul) return;
    mesgul = true;
    denetleBtn.disabled = true;
    uygulaBtn.disabled = true;
    denetleBtn.textContent = '⟳ Denetleniyor…';
    try {
      sonDurum = await guncellemeKontrolEt(zorla);
      ciz();
    } catch (hata) {
      sonDurum = null;
      durumEl.textContent = hata instanceof Error ? hata.message : 'Güncelleme denetlenemedi.';
      notEl.style.display = 'none';
      uygulaBtn.style.display = 'none';
    } finally {
      mesgul = false;
      denetleBtn.disabled = false;
      uygulaBtn.disabled = false;
      denetleBtn.textContent = '⟳ Güncellemeleri denetle';
    }
  };

  denetleBtn.addEventListener('click', () => { void denetle(true); });

  uygulaBtn.addEventListener('click', async () => {
    if (!sonDurum || sonDurum.durum !== 'yeni') return;
    const hedef = sonDurum;
    uygulaBtn.disabled = true;
    denetleBtn.disabled = true;
    uygulaBtn.textContent = 'İndiriliyor…';
    try {
      const sonuc = await guncellemeUygula(hedef, (metin) => {
        durumEl.textContent = metin;
      });
      if (!sonuc.tamam) durumEl.textContent = sonuc.hata || 'Güncelleme başlatılamadı.';
    } catch (hata) {
      durumEl.textContent = hata instanceof Error ? hata.message : 'Güncelleme başlatılamadı.';
    } finally {
      uygulaBtn.disabled = false;
      denetleBtn.disabled = false;
      uygulaBtn.textContent = 'Güncelle';
    }
  });

  void denetle(false);
}

// ─── TEMA SEÇ ────────────────────────────────────────────
function selectSpTheme(key) {
  document.querySelectorAll('.sp-tc').forEach(t => t.classList.toggle('active', t.dataset.theme === key));
  applyTheme(key);
  updateSpPreview(key);
  const editor = document.getElementById('spCustomEditor');
  if (editor) editor.style.display = key === 'custom' ? 'block' : 'none';
}

function updateSpPreview(key) {
  const t = SP_THEMES[key] || SP_THEMES['obsidian-gold'];
  const set = (id, prop, val) => { const el = document.getElementById(id); if(el) el.style[prop] = val; };
  set('spvNav', 'background', t.nav);
  set('spvNav', 'borderBottomColor', t.border);
  set('spvBody', 'background', t.bg);
  set('spvStats', 'background', t.border);
  set('spvBadge', 'background', t.accent);
  set('spvBadge', 'color', t.bg);
  set('spvAi', 'color', t.ai);
  set('spvTitle', 'color', t.text);
  document.querySelectorAll('#spvStats .spv-num').forEach(el => el.style.color = t.accent);
  set('spvN3', 'color', t.ai);
}

// ─── ÖZEL TEMA EDİTÖRÜ ───────────────────────────────────
function loadSpCustomTheme() {
  try {
    const c = JSON.parse(localStorage.getItem('aot-custom-theme') || '{}');
    if (c.bgVal !== undefined) document.getElementById('spBgSlider').value = c.bgVal;
    if (c.textVal !== undefined) document.getElementById('spTextSlider').value = c.textVal;
    if (c.accent) {
       document.getElementById('spHexInput').value = c.accent.replace('#', '');
       if (window.spColorPicker) window.spColorPicker.color.hexString = c.accent;
    }
    onSpCustomSlidersChange(c.accent || '#d4af37');
  } catch(e) {}
}

function setSpCustomColor(hex) {
  if (!hex.startsWith('#')) hex = '#' + hex;
  if (window.spColorPicker) {
    window.spColorPicker.color.hexString = hex;
  }
  document.getElementById('spHexInput').value = hex.replace('#', '');
  onSpCustomSlidersChange(hex);
}

function onSpCustomSlidersChange(passedHex) {
  let accent = typeof passedHex === 'string' ? passedHex : null;
  if (!accent) {
    if (window.spColorPicker) accent = window.spColorPicker.color.hexString;
    else accent = '#' + document.getElementById('spHexInput').value;
  }
  if (!accent.startsWith('#')) accent = '#' + accent;

  const bgSlider = document.getElementById('spBgSlider');
  const textSlider = document.getElementById('spTextSlider');
  if (!bgSlider || !textSlider) return;
  
  const bgVal = parseInt(bgSlider.value);
  const textVal = parseInt(textSlider.value);
  
  document.getElementById('spBgVal').textContent = bgVal + '%';
  document.getElementById('spTextVal').textContent = textVal + '%';
  
  const bgC = Math.floor((bgVal / 100) * 255);
  const bg = '#' + bgC.toString(16).padStart(2,'0').repeat(3);
  
  const txtC = Math.floor(102 + (textVal / 100) * 153);
  const text = '#' + txtC.toString(16).padStart(2,'0').repeat(3);
  
  SP_THEMES['custom'] = { ...SP_THEMES['custom'], bg, nav: adjustColor(bg, 10), accent, text, border: adjustColor(bg, 20) };
  
  if (document.querySelector('.sp-tc[data-theme="custom"]')?.classList.contains('active')) {
    applyTheme('custom');
  }
}

function saveSpCustom(event) {
  const bgSlider = document.getElementById('spBgSlider');
  const textSlider = document.getElementById('spTextSlider');
  
  const bgVal = parseInt(bgSlider.value);
  const bgC = Math.floor((bgVal / 100) * 255);
  const bg = '#' + bgC.toString(16).padStart(2,'0').repeat(3);
  
  const textVal = parseInt(textSlider.value);
  const txtC = Math.floor(102 + (textVal / 100) * 153);
  const text = '#' + txtC.toString(16).padStart(2,'0').repeat(3);
  
  let accent = window.spColorPicker ? window.spColorPicker.color.hexString : '#' + document.getElementById('spHexInput').value;
  if(!accent.startsWith('#')) accent = '#' + accent;
  
  const customTheme = {
    name: 'Özel Tema', icon: '✦',
    bg, nav: adjustColor(bg, 10), accent, border: adjustColor(bg, 20),
    text, muted: adjustColor(text, -60), ai: '#00d4aa'
  };
  
  SP_THEMES['custom'] = customTheme;
  localStorage.setItem('aot-custom-theme', JSON.stringify({ bgVal, textVal, accent }));
  applyTheme('custom');
  updateSpPreview('custom');
  selectSpTheme('custom');
  
  const btn = event ? event.target : document.getElementById('spSaveCustomBtn');
  if (btn) {
    const oldText = btn.textContent;
    btn.textContent = '✓ Kaydedildi!';
    btn.style.background = '#00d4aa';
    btn.style.color = '#000';
    setTimeout(() => { btn.textContent = oldText; btn.style.background = ''; btn.style.color = ''; }, 2000);
  }
}

function resetSpCustom() {
  document.getElementById('spBgSlider').value = 5;
  document.getElementById('spTextSlider').value = 80;
  if (window.spColorPicker) window.spColorPicker.color.hexString = '#d4af37';
  document.getElementById('spHexInput').value = 'd4af37';
  onSpCustomSlidersChange('#d4af37');
}

// ─── DİL SEÇ ─────────────────────────────────────────────
// Dil değişimi artık tamamen yerel i18n motoruna (js/i18n.ts) bağlıdır:
// sözlük uygulanır, eşya adları çevrilir, olay yayılır ve dinamik içerik
// tazelemesi için sayfa yenilenir.
function selectSpLang(lang) {
  localStorage.setItem('aot-lang', lang);
  document.querySelectorAll('.sp-lang-btn').forEach(b => b.classList.toggle('active', b.dataset.lang === lang));
  const langDisplay = document.getElementById('currentLangDisplay');
  const flags = { tr:'TR', en:'EN', ru:'RU', de:'DE', fr:'FR', pl:'PL', pt:'PT', es:'ES', kr:'KR', it:'IT', ja:'JA', zh:'ZH', id:'ID', ar:'AR' };
  if (langDisplay) langDisplay.textContent = flags[lang] || lang.toUpperCase();

  if (window.AOTi18n && typeof window.AOTi18n.setLang === 'function') {
    window.AOTi18n.setLang(lang);
  } else if (typeof _applyLang === 'function') {
    _applyLang(lang);
  }
}

// ─── SUNUCU SEÇ ──────────────────────────────────────────
let SP_SERVERS = {
  europe: 'europe.albion-online-data.com',
  americas: 'west.albion-online-data.com',
  asia: 'east.albion-online-data.com'
};

function selectSpServer(key) {
  localStorage.setItem('aot-server', key);
  window._albionApiDomain = SP_SERVERS[key] || SP_SERVERS.europe;

  // main.ts AppConfig üzerinden okur; orayı da güncelle ve tercihi kalıcı yap
  if (window.AppConfig) window.AppConfig.server = key;
  try {
    const settings = JSON.parse(localStorage.getItem('aot_pnasf_settings') || '{}');
    settings.server = key;
    localStorage.setItem('aot_pnasf_settings', JSON.stringify(settings));
  } catch (_) { /* bozuk kayıt */ }

  document.querySelectorAll('.sp-srv-btn[data-server]').forEach(b => b.classList.toggle('active', b.dataset.server === key));
  const badge = document.getElementById('globalServerBadge');
  if (badge) badge.textContent = { europe: 'EU', americas: 'NA', asia: 'AS' }[key] || key.toUpperCase();

  // Altın/fiyat panelleri yeni sunucuya göre yenilensin
  window.dispatchEvent(new CustomEvent('app_settings_updated'));
}

// ─── YAZI BOYU ───────────────────────────────────────────
function selectSpFontSize(sz) {
  document.documentElement.style.fontSize = sz;
  localStorage.setItem('aot-fontsize', sz);
  document.querySelectorAll('.sp-srv-btn[data-fontsize]').forEach(b => {
    b.classList.toggle('active', b.dataset.fontsize === sz);
  });
}

// ─── VERİ TAZELİĞİ ───────────────────────────────────────
// Bot feed'lerinin yaşı; bot çökerse panelde kırmızı görünür.
// CI tarafı: scripts/feed-health.cjs (npm run health).
function feedSatiri(ad: string, yas: string, renk: string, ozet: string): string {
  return `<div style="display:flex;justify-content:space-between;gap:8px;"><span>${escapeHtml(ad)}</span><span><strong style="color:${renk}">${escapeHtml(yas)}</strong>${ozet ? ` · ${escapeHtml(ozet)}` : ''}</span></div>`;
}

async function updateSpFeedHealth() {
  const kutu = document.getElementById('spFeedHealth');
  if (!kutu) return;
  const kaynaklar: Array<[string, string, (d: any) => string | undefined, (d: any) => string]> = [
    ['PvP bot feed', 'data/pvp-feed.json', (d) => d.fetchedAt, (d) => `${Object.keys(d.servers || {}).length} sunucu`],
    ['Haber feed', 'data/feed.json', (d) => d.lastUpdate, (d) => `${Array.isArray(d.items) ? d.items.length : 0} haber`],
    ['Piyasa fırsatları', 'data/opportunities.json', (d) => d.lastUpdate, (d) => `${Array.isArray(d.opportunities) ? d.opportunities.length : 0} fırsat`],
    ['Savaş arşivi', 'data/archive/meta.json', (d) => d.generatedAt || d.lastUpdate, () => 'günlük snapshot'],
  ];
  const satirlar = await Promise.all(kaynaklar.map(async ([ad, yol, zaman, ozet]) => {
    try {
      const yanit = await fetch(`${yol}?_=${Date.now()}`, { cache: 'no-cache' });
      if (!yanit.ok) throw new Error(`HTTP ${yanit.status}`);
      const veri = await yanit.json();
      const t = Date.parse(zaman(veri) || '');
      if (!Number.isFinite(t)) return feedSatiri(ad, 'tarih yok', '#f87171', ozet(veri));
      const dk = Math.round((Date.now() - t) / 60000);
      const renk = dk <= 30 ? '#4ade80' : dk <= 1440 ? '#fbbf24' : '#f87171';
      const yas = dk < 90 ? `${dk} dk önce`
        : dk < 48 * 60 ? `${Math.round(dk / 60)} saat önce`
        : `${Math.round(dk / 1440)} gün önce`;
      return feedSatiri(ad, yas, renk, ozet(veri));
    } catch {
      return feedSatiri(ad, 'erişilemedi', '#f87171', '');
    }
  }));
  kutu.innerHTML = satirlar.join('');
}

// ─── ÖNBELLEK ────────────────────────────────────────────
function updateSpCacheInfo() {
  const el = document.getElementById('spCacheInfo');
  if (!el) return;
  if (window.albionImageCache) {
    window.albionImageCache.getCacheStats().then(stats => {
      el.textContent = `${stats.size}/${stats.maxSize} resim (${stats.usage}%)`;
    }).catch(() => { el.textContent = 'Önbellek bilgisi alınamadı'; });
  } else {
    el.textContent = 'Önbellek sistemi hazır değil';
  }
}

function clearSpCache() {
  if (window.albionImageCache) {
    window.albionImageCache.clearCache().then(() => {
      updateSpCacheInfo();
      const btn = document.querySelector('[onclick="clearSpCache()"]');
      if (btn) { btn.innerHTML = '<i class="fa-solid fa-check mr-1"></i> Temizlendi!'; setTimeout(() => { btn.innerHTML = '<i class="fa-solid fa-trash mr-1"></i> Temizle'; }, 2000); }
    });
  }
}

// ─── BAŞLANGIÇTA TEMA UYGULA ─────────────────────────────
(function initSpTheme() {
  const savedTheme = localStorage.getItem('aot-theme') || 'obsidian-gold';
  const savedFontSize = localStorage.getItem('aot-fontsize') || '14px';
  const savedServer = localStorage.getItem('aot-server') || 'europe';

  // Custom tema varsa yükle
  if (savedTheme === 'custom') {
    try {
      const c = JSON.parse(localStorage.getItem('aot-custom-theme') || '{}');
      if (c.bgVal !== undefined && c.accent) {
        const bgC = Math.floor((c.bgVal / 100) * 255);
        const bg = '#' + bgC.toString(16).padStart(2,'0').repeat(3);
        
        const textVal = c.textVal !== undefined ? c.textVal : 80;
        const txtC = Math.floor(102 + (textVal / 100) * 153);
        const text = '#' + txtC.toString(16).padStart(2,'0').repeat(3);
        
        SP_THEMES['custom'] = {
          ...SP_THEMES['custom'], bg: bg,
          nav: adjustColor(bg, 10), accent: c.accent,
          border: adjustColor(bg, 20), text: text
        };
      }
    } catch(e) {}
  }

  applyTheme(savedTheme);
  document.documentElement.style.fontSize = savedFontSize;

  // Sunucu uygula
  if (SP_SERVERS[savedServer]) {
    window._albionApiDomain = SP_SERVERS[savedServer];
  }

  // Navbar dil rozeti senkronizasyonu
  setTimeout(() => {
    let currentLang = localStorage.getItem('aot-lang') || 'tr';
    const flags = { tr:'TR', en:'EN', ru:'RU', de:'DE', fr:'FR', pl:'PL', pt:'PT', es:'ES', kr:'KR', ko:'KR', it:'IT', ja:'JA', zh:'ZH', id:'ID', ar:'AR' };
    const langDisplay = document.getElementById('currentLangDisplay');
    if (langDisplay) langDisplay.textContent = flags[currentLang] || currentLang.toUpperCase();
  }, 100);
})();

// --- Modül dönüşümü: üst düzey semboller window üzerinden paylaşılır ---
declare global {
  var SP_THEMES: any;
  var applyTheme: any;
  var hexToRgb: any;
  var adjustColor: any;
  var buildSettingsPanel: any;
  var openSettingsPanel: any;
  var closeSettingsPanel: any;
  var selectSpTheme: any;
  var updateSpPreview: any;
  var loadSpCustomTheme: any;
  var setSpCustomColor: any;
  var onSpCustomSlidersChange: any;
  var saveSpCustom: any;
  var resetSpCustom: any;
  var selectSpLang: any;
  var SP_SERVERS: any;
  var selectSpServer: any;
  var selectSpFontSize: any;
  var updateSpCacheInfo: any;
  var clearSpCache: any;
}

let applyTheme_windowOverride: any;
let hexToRgb_windowOverride: any;
let adjustColor_windowOverride: any;
let buildSettingsPanel_windowOverride: any;
let openSettingsPanel_windowOverride: any;
let closeSettingsPanel_windowOverride: any;
let selectSpTheme_windowOverride: any;
let updateSpPreview_windowOverride: any;
let loadSpCustomTheme_windowOverride: any;
let setSpCustomColor_windowOverride: any;
let onSpCustomSlidersChange_windowOverride: any;
let saveSpCustom_windowOverride: any;
let resetSpCustom_windowOverride: any;
let selectSpLang_windowOverride: any;
let selectSpServer_windowOverride: any;
let selectSpFontSize_windowOverride: any;
let updateSpCacheInfo_windowOverride: any;
let clearSpCache_windowOverride: any;

Object.defineProperty(window, 'SP_THEMES', {
  get: () => SP_THEMES,
  set: (value) => { SP_THEMES = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'applyTheme', {
  get: () => (applyTheme_windowOverride !== undefined ? applyTheme_windowOverride : applyTheme),
  set: (value) => { applyTheme_windowOverride = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'hexToRgb', {
  get: () => (hexToRgb_windowOverride !== undefined ? hexToRgb_windowOverride : hexToRgb),
  set: (value) => { hexToRgb_windowOverride = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'adjustColor', {
  get: () => (adjustColor_windowOverride !== undefined ? adjustColor_windowOverride : adjustColor),
  set: (value) => { adjustColor_windowOverride = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'buildSettingsPanel', {
  get: () => (buildSettingsPanel_windowOverride !== undefined ? buildSettingsPanel_windowOverride : buildSettingsPanel),
  set: (value) => { buildSettingsPanel_windowOverride = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'openSettingsPanel', {
  get: () => (openSettingsPanel_windowOverride !== undefined ? openSettingsPanel_windowOverride : openSettingsPanel),
  set: (value) => { openSettingsPanel_windowOverride = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'closeSettingsPanel', {
  get: () => (closeSettingsPanel_windowOverride !== undefined ? closeSettingsPanel_windowOverride : closeSettingsPanel),
  set: (value) => { closeSettingsPanel_windowOverride = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'selectSpTheme', {
  get: () => (selectSpTheme_windowOverride !== undefined ? selectSpTheme_windowOverride : selectSpTheme),
  set: (value) => { selectSpTheme_windowOverride = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'updateSpPreview', {
  get: () => (updateSpPreview_windowOverride !== undefined ? updateSpPreview_windowOverride : updateSpPreview),
  set: (value) => { updateSpPreview_windowOverride = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'loadSpCustomTheme', {
  get: () => (loadSpCustomTheme_windowOverride !== undefined ? loadSpCustomTheme_windowOverride : loadSpCustomTheme),
  set: (value) => { loadSpCustomTheme_windowOverride = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'setSpCustomColor', {
  get: () => (setSpCustomColor_windowOverride !== undefined ? setSpCustomColor_windowOverride : setSpCustomColor),
  set: (value) => { setSpCustomColor_windowOverride = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'onSpCustomSlidersChange', {
  get: () => (onSpCustomSlidersChange_windowOverride !== undefined ? onSpCustomSlidersChange_windowOverride : onSpCustomSlidersChange),
  set: (value) => { onSpCustomSlidersChange_windowOverride = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'saveSpCustom', {
  get: () => (saveSpCustom_windowOverride !== undefined ? saveSpCustom_windowOverride : saveSpCustom),
  set: (value) => { saveSpCustom_windowOverride = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'resetSpCustom', {
  get: () => (resetSpCustom_windowOverride !== undefined ? resetSpCustom_windowOverride : resetSpCustom),
  set: (value) => { resetSpCustom_windowOverride = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'selectSpLang', {
  get: () => (selectSpLang_windowOverride !== undefined ? selectSpLang_windowOverride : selectSpLang),
  set: (value) => { selectSpLang_windowOverride = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'SP_SERVERS', {
  get: () => SP_SERVERS,
  set: (value) => { SP_SERVERS = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'selectSpServer', {
  get: () => (selectSpServer_windowOverride !== undefined ? selectSpServer_windowOverride : selectSpServer),
  set: (value) => { selectSpServer_windowOverride = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'selectSpFontSize', {
  get: () => (selectSpFontSize_windowOverride !== undefined ? selectSpFontSize_windowOverride : selectSpFontSize),
  set: (value) => { selectSpFontSize_windowOverride = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'updateSpCacheInfo', {
  get: () => (updateSpCacheInfo_windowOverride !== undefined ? updateSpCacheInfo_windowOverride : updateSpCacheInfo),
  set: (value) => { updateSpCacheInfo_windowOverride = value; },
  configurable: true, enumerable: true });
Object.defineProperty(window, 'clearSpCache', {
  get: () => (clearSpCache_windowOverride !== undefined ? clearSpCache_windowOverride : clearSpCache),
  set: (value) => { clearSpCache_windowOverride = value; },
  configurable: true, enumerable: true });

export {};
