// AoT-PNASF — Gerçek Yapay Zeka & Veri Tabanlı Öneri Servisi
//
// İki katmanlı çalışır (sıfır sunucu maliyeti, sıfır sızdırılmış anahtar):
//   1. BYOK (Kendi Anahtarını Getir) — Kullanıcı Ayarlar → Yapay Zeka
//      bölümüne ücretsiz Google AI Studio Gemini anahtarını girerse istekler
//      doğrudan tarayıcıdan Gemini REST API'ye gider. Anahtar yalnızca
//      kullanıcının tarayıcısında (localStorage) tutulur.
//   2. Yerel Veri Motoru (varsayılan, ücretsiz, anahtar gerektirmez) —
//      data/builds-library.json, data/archive/meta.json, data/opportunities.json
//      ve gerçek oyun içi yetenek verisi üzerinden anlık, halüsinasyonsuz
//      build, oyuncu analizi ve piyasa fırsatı önerisi üretir.

import { getArchiveServerKey } from './albion-config';

const KEY_STORAGE = 'aot-ai-gemini-key';
const MODEL_STORAGE = 'aot-ai-gemini-model';
const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';

export interface AiConfig {
  provider: 'gemini' | 'local';
  apiKey: string;
  model: string;
}

interface BuildEntry {
  id?: string;
  slug?: string;
  title?: string;
  weaponName?: string;
  category?: string;
  tags?: string[];
  upvotes?: number;
  url?: string;
  items?: Record<string, { id?: string; base?: string; name?: string; skills?: string[] } | null>;
}

let cachedBuilds: BuildEntry[] | null = null;
let cachedMeta: any | null = null;
let cachedOpportunities: any[] | null = null;

function readStorage(key: string): string {
  try { return (localStorage.getItem(key) || '').trim(); } catch { return ''; }
}

function writeStorage(key: string, val: string): void {
  try {
    if (val) localStorage.setItem(key, val);
    else localStorage.removeItem(key);
  } catch { /* depolama kapalı */ }
}

export function getAiConfig(): AiConfig {
  const apiKey = readStorage(KEY_STORAGE);
  const model = readStorage(MODEL_STORAGE) || DEFAULT_GEMINI_MODEL;
  return {
    provider: apiKey ? 'gemini' : 'local',
    apiKey,
    model,
  };
}

export function saveAiConfig(apiKey: string, model?: string): AiConfig {
  const cleanKey = String(apiKey || '').trim();
  const cleanModel = String(model || DEFAULT_GEMINI_MODEL).trim() || DEFAULT_GEMINI_MODEL;
  writeStorage(KEY_STORAGE, cleanKey);
  writeStorage(MODEL_STORAGE, cleanModel);
  window.dispatchEvent(new CustomEvent('aot_ai_config_changed', { detail: getAiConfig() }));
  return getAiConfig();
}

export function getAiModeLabel(): string {
  const cfg = getAiConfig();
  return cfg.provider === 'gemini' ? `Gemini (${cfg.model})` : 'Yerel Veri Motoru (Ücretsiz)';
}

// ─── Veri yükleyiciler (tembel + önbellekli) ────────────────
async function loadBuilds(): Promise<BuildEntry[]> {
  if (cachedBuilds) return cachedBuilds;
  try {
    const res = await fetch('data/builds-library.json', { cache: 'force-cache' });
    if (!res.ok) return [];
    const data = await res.json();
    cachedBuilds = Array.isArray(data?.builds) ? data.builds : (Array.isArray(data) ? data : []);
  } catch {
    cachedBuilds = [];
  }
  return cachedBuilds || [];
}

async function loadMeta(): Promise<any | null> {
  if (cachedMeta) return cachedMeta;
  try {
    const res = await fetch('data/archive/meta.json', { cache: 'no-cache' });
    if (!res.ok) return null;
    cachedMeta = await res.json();
  } catch {
    cachedMeta = null;
  }
  return cachedMeta;
}

async function loadOpportunities(): Promise<any[]> {
  if (cachedOpportunities) return cachedOpportunities;
  try {
    const res = await fetch('data/opportunities.json', { cache: 'no-cache' });
    if (!res.ok) return [];
    const data = await res.json();
    cachedOpportunities = Array.isArray(data?.opportunities) ? data.opportunities : [];
  } catch {
    cachedOpportunities = [];
  }
  return cachedOpportunities || [];
}

// ─── Google Gemini Free Tier istemcisi (BYOK) ───────────────
async function callGemini(params: { messages?: Array<{ role: string; content: string }>; timeoutMs?: number }): Promise<string> {
  const cfg = getAiConfig();
  if (!cfg.apiKey) throw new Error('Gemini API anahtarı tanımlı değil.');

  const msgs = Array.isArray(params.messages) ? params.messages : [];
  const systemParts = msgs.filter((m) => m.role === 'system').map((m) => ({ text: String(m.content || '') }));
  const contents = msgs
    .filter((m) => m.role !== 'system')
    .map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(m.content || '') }],
    }));

  if (!contents.length) contents.push({ role: 'user', parts: [{ text: 'Merhaba' }] });

  const body: Record<string, any> = {
    contents,
    generationConfig: {
      temperature: 0.7,
      maxOutputTokens: 2048,
    },
  };
  if (systemParts.length) {
    body.systemInstruction = { parts: systemParts };
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(params.timeoutMs || 35000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gemini HTTP ${res.status}${errText ? `: ${errText.slice(0, 180)}` : ''}`);
  }

  const json = await res.json();
  const text = json?.candidates?.[0]?.content?.parts?.map((p: any) => p?.text || '').join('') || '';
  if (!text) throw new Error('Gemini boş yanıt döndürdü.');
  return text;
}

export async function testGeminiConnection(): Promise<{ ok: boolean; message: string }> {
  const cfg = getAiConfig();
  if (!cfg.apiKey) {
    return { ok: false, message: 'Önce ücretsiz bir Gemini API anahtarı girin.' };
  }
  try {
    const reply = await callGemini({
      messages: [{ role: 'user', content: 'Sadece "BAĞLANDI" yaz.' }],
      timeoutMs: 12000,
    });
    return { ok: true, message: `Bağlantı başarılı (${cfg.model}): ${reply.trim().slice(0, 40)}` };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'Bağlantı hatası.' };
  }
}

// ─── Yerel Veri Motoru: Kişisel Build Üretici ───────────────
function normalizeBaseId(id: string): string {
  return String(id || '').toUpperCase().replace(/^T\d+_/, '').replace(/@\d+$/, '').replace(/_LEVEL\d+$/, '');
}

function mapBuildItems(entry: BuildEntry | undefined, weaponName: string, weaponId: string, isPvp: boolean): Record<string, any> {
  const src = entry?.items || {};
  const convert = (slot: any, fallbackName: string, fallbackId: string, fallbackSkills: string[] = []) => {
    if (!slot || (!slot.id && !slot.base && !slot.name)) {
      if (!fallbackId) return null;
      return { name: fallbackName, id: fallbackId, skills: fallbackSkills };
    }
    const id = String(slot.id || (slot.base ? `T8_${slot.base}` : fallbackId));
    const name = String(slot.name || fallbackName || id);
    const skills = Array.isArray(slot.skills) && slot.skills.length
      ? slot.skills.slice(0, 5).map((s: any) => (typeof s === 'string' ? s : String(s?.name || ''))).filter(Boolean)
      : fallbackSkills;
    return { name, id, skills };
  };

  const weaponObj = convert(src.weapon, weaponName, weaponId, []);
  if (weaponObj && !weaponObj.skills?.length) {
    const baseSpells = (window as any).AOT_DATA?.spells?.[weaponId] || (window as any).AOT_DATA?.spells?.[normalizeBaseId(weaponId)];
    if (Array.isArray(baseSpells) && baseSpells.length) {
      weaponObj.skills = baseSpells.slice(0, 4).map((s: any) => `${s.slot || ''}: ${s.name || ''}`.trim());
    }
  }

  return {
    weapon: weaponObj,
    offhand: src.offhand ? convert(src.offhand, '', '', []) : null,
    head: convert(src.head || src.helmet, isPvp ? 'Hunter Hood' : 'Scholar Cowl', isPvp ? 'T8_HEAD_LEATHER_SET2' : 'T8_HEAD_CLOTH_SET1'),
    chest: convert(src.chest || src.armor, isPvp ? 'Stalker Jacket' : 'Mercenary Jacket', isPvp ? 'T8_ARMOR_LEATHER_MORGANA' : 'T8_ARMOR_LEATHER_SET1'),
    shoes: convert(src.shoes || src.boots, isPvp ? 'Soldier Boots' : 'Scholar Sandals', isPvp ? 'T8_SHOES_PLATE_SET1' : 'T8_SHOES_CLOTH_SET1'),
    cape: convert(src.cape, isPvp ? 'Caerleon Cape' : 'Thetford Cape', isPvp ? 'T8_CAPEITEM_FW_CAERLEON' : 'T8_CAPEITEM_FW_THETFORD'),
    food: convert(src.food, isPvp ? 'Roast Pork' : 'Beef Stew', isPvp ? 'T7_MEAL_ROAST' : 'T8_MEAL_STEW'),
    potion: convert(src.potion, isPvp ? 'Healing Potion' : 'Poison Potion', isPvp ? 'T6_POTION_HEAL' : 'T6_POTION_POISON'),
  };
}

function isPveCategory(b: BuildEntry): boolean {
  const hay = `${b.category || ''} ${(b.tags || []).join(' ')} ${b.title || ''}`.toUpperCase();
  return /PVE|FAME|DUNGEON|GROUP_DUNGEON|SOLO_DUNGEON|HCE|RAID|STATICS|WORLD_BOSS/.test(hay);
}

function isPvpCategory(b: BuildEntry): boolean {
  const hay = `${b.category || ''} ${(b.tags || []).join(' ')} ${b.title || ''}`.toUpperCase();
  return /PVP|MIST|CORRUPT|GANK|ZVZ|SMALL|HELLGATE|CRYSTAL|ARENA|ROAM/.test(hay);
}

async function generateLocalPersonalBuild(userPrompt: string): Promise<string> {
  const weaponMatch = userPrompt.match(/"([^"]+)" \((T[^)]+)\)/);
  const weaponName = weaponMatch ? weaponMatch[1] : 'Claymore';
  const weaponId = weaponMatch ? weaponMatch[2] : 'T8_2H_CLAYMORE';
  const baseId = normalizeBaseId(weaponId);

  const [builds, meta] = await Promise.all([loadBuilds(), loadMeta()]);
  const matching = builds
    .filter((b) => {
      const bw = normalizeBaseId(b.items?.weapon?.base || b.items?.weapon?.id || '');
      const bn = String(b.weaponName || b.items?.weapon?.name || b.title || '').toLowerCase();
      return (bw && bw === baseId) || (weaponName && bn.includes(weaponName.toLowerCase()));
    })
    .sort((a, b) => (b.upvotes || 0) - (a.upvotes || 0));

  const pvePick = matching.find(isPveCategory) || matching[0] || builds.find(isPveCategory);
  const pvpPick = matching.find((b) => isPvpCategory(b) && b.id !== pvePick?.id) || matching.find(isPvpCategory) || matching[1] || builds.find(isPvpCategory);

  const srvKey = getArchiveServerKey();
  const metaList: any[] = meta?.servers?.[srvKey]?.weapons || [];
  const metaStat = metaList.find((w) => normalizeBaseId(w.id) === baseId);
  const metaNote = metaStat
    ? ` (Meta: %${metaStat.wr} kazanma, ort. ${Math.round(metaStat.ip)} IP, ${metaStat.k + metaStat.d} maç)`
    : '';

  const pveDesc = pvePick
    ? `Topluluk favorisi (${pvePick.upvotes || 0} oy): ${pvePick.title || weaponName}${metaNote}.`
    : `${weaponName} için dengeli PvE temizleme seti${metaNote}.`;
  const pvpDesc = pvpPick
    ? `Topluluk favorisi (${pvpPick.upvotes || 0} oy): ${pvpPick.title || weaponName}${metaNote}.`
    : `${weaponName} için 1v1 / küçük ölçek PvP seti${metaNote}.`;

  return JSON.stringify({
    pve: {
      name: pvePick?.title ? `PvE · ${pvePick.title}` : `PvE · ${weaponName}`,
      description: pveDesc,
      items: mapBuildItems(pvePick, weaponName, weaponId, false),
    },
    pvp: {
      name: pvpPick?.title ? `PvP · ${pvpPick.title}` : `PvP · ${weaponName}`,
      description: pvpDesc,
      items: mapBuildItems(pvpPick, weaponName, weaponId, true),
    },
  });
}

// ─── Yerel Veri Motoru: PvP Oyuncu Analizi ──────────────────
function parseNumericLine(text: string, label: string): number {
  const m = text.match(new RegExp(`${label}:\\s*([\\d.,]+)`, 'i'));
  if (!m) return 0;
  return Number(m[1].replace(/[^\d]/g, '')) || 0;
}

function generateLocalPlayerAnalysis(userPrompt: string): string {
  const nameMatch = userPrompt.match(/Oyuncu Adı:\s*(.+)/i);
  const kdMatch = userPrompt.match(/K\/D Oranı:\s*([\d.,]+)/i);
  const guildMatch = userPrompt.match(/Lonca:\s*(.+)/i);
  const weaponMatch = userPrompt.match(/Son Görülen Silah:\s*(.+)/i);

  const name = (nameMatch?.[1] || 'Oyuncu').trim();
  const kd = parseFloat((kdMatch?.[1] || '0').replace(',', '.')) || 0;
  const guild = (guildMatch?.[1] || '').trim();
  const weapon = (weaponMatch?.[1] || '').trim();

  const killFame = parseNumericLine(userPrompt, 'Kill Fame');
  const deathFame = parseNumericLine(userPrompt, 'Death Fame');
  const pveFame = parseNumericLine(userPrompt, 'PvE Fame');
  const gatherFame = parseNumericLine(userPrompt, 'Toplayıcılık Fame');
  const craftFame = parseNumericLine(userPrompt, 'Üretim Fame');
  const totalFame = Math.max(1, killFame + pveFame + gatherFame + craftFame);

  const pvpShare = Math.round((killFame / totalFame) * 100);
  const pveShare = Math.round((pveFame / totalFame) * 100);
  const econShare = Math.round(((gatherFame + craftFame) / totalFame) * 100);

  let archetype = 'Dengeli Maceracı';
  let roast = '';
  if (kd >= 3 && killFame >= 1_000_000) {
    archetype = 'Avcı / PvP Canavarı';
    roast = `${name}, %${pvpShare} Kill Fame payı ve ${kd.toFixed(2)} K/D ile kırmızı-siyah bölgelerde korkulu rüya.`;
  } else if (kd >= 1.5 && killFame >= 200_000) {
    archetype = 'Soğukkanlı Düellocu';
    roast = `${name} girdiği savaşlardan genelde kârlı çıkıyor (${kd.toFixed(2)} K/D).`;
  } else if (econShare >= 35) {
    archetype = 'Ekonomi Baronu';
    roast = `${name} kılıçtan çok kazma ve örsle konuşuyor (Toplama+Üretim payı %${econShare}); piyasayı bu oyuncular ayakta tutuyor.`;
  } else if (pveShare >= 70 && killFame < deathFame) {
    archetype = 'Zindan Emekçisi';
    roast = `${name} zindanlarda yaşamayı seviyor (%${pveShare} PvE) ama PvP'de biraz temkinli olmakta fayda var (${kd.toFixed(2)} K/D).`;
  } else if (kd > 0 && kd < 0.5 && deathFame > 100_000) {
    archetype = 'Cesur Bağışçı';
    roast = `${name} yüksek riskten çekinmiyor — ganker'ların ekonomisine katkısı büyük (${kd.toFixed(2)} K/D), ama deneyim böyle kazanılıyor!`;
  } else {
    roast = `${name} için dağılım: %${pvpShare} PvP · %${pveShare} PvE · %${econShare} Ekonomi (K/D ${kd.toFixed(2)}).`;
  }

  const guildNote = guild && guild !== '-' && guild.toLowerCase() !== 'yok'
    ? ` ${guild} loncası altında sahada.`
    : ' Bağımsız (yalnız kurt) takılıyor.';
  const weaponNote = weapon && weapon !== '-' && weapon.toLowerCase() !== 'bilinmiyor'
    ? ` Son görülen silah: ${weapon}.`
    : '';
  const hint = ' (Yerel veri analizi — Ayarlar → Yapay Zeka üzerinden ücretsiz Gemini anahtarı ekleyerek detaylı AI yorumu açabilirsiniz.)';

  return `🎯 Profil Tipi: ${archetype}\n${roast}${guildNote}${weaponNote}${hint}`;
}

// ─── Yerel Veri Motoru: Silver & Arbitraj Önerisi ───────────
async function generateLocalSilverAdvice(userPrompt: string): Promise<string> {
  const num = (k: string) => {
    const m = userPrompt.match(new RegExp(`"${k}":\\s*([\\d.]+)`));
    return m ? Number(m[1]) : undefined;
  };
  const weeklySilver = num('weeklySilver');
  const weeklyLoot = num('weeklyLoot');
  const weeklyFame = num('weeklyFame');

  const opps = await loadOpportunities();
  let recommendation = '';
  if (opps.length) {
    const top = opps.slice(0, 3).map((o: any, i: number) =>
      `${i + 1}. ${o.itemName || o.item}: ${o.from} → ${o.to} (net +${Math.round(o.profit || 0).toLocaleString('tr-TR')} gümüş, %${o.profitPercent || '?'})`
    );
    recommendation = `Güncel doğrulanmış fırsatlar: ${top.join(' · ')}`;
  } else {
    recommendation = 'Şu an önbellekte doğrulanmış piyasa fırsatı yok; Karaborsa sekmesinden canlı tarama başlatabilirsiniz.';
  }

  return JSON.stringify({
    weeklySilver,
    weeklyLoot,
    weeklyFame,
    aiRecommendation: recommendation,
  });
}

// ─── Ortak miniappsAI köprüsü ───────────────────────────────
function createAiBridge() {
  return {
    callModel: async (params: { modelId?: string; messages?: Array<{ role: string; content: string }>; timeoutMs?: number }) => {
      const cfg = getAiConfig();
      if (cfg.provider === 'gemini') {
        try {
          const text = await callGemini(params);
          return { result: text, provider: 'gemini' };
        } catch (err) {
          console.warn('[AOT AI] Gemini çağrısı başarısız, yerel veri motoruna düşülüyor:', err);
        }
      }

      const msgs = Array.isArray(params.messages) ? params.messages : [];
      const joined = msgs.map((m) => String(m.content || '')).join('\n');

      if (joined.includes('Albion Online oyuncusunu') || joined.includes('Kill Fame:')) {
        return { result: generateLocalPlayerAnalysis(joined), provider: 'local' };
      }
      if (joined.includes('weeklySilver') && joined.includes('weeklyLoot')) {
        return { result: await generateLocalSilverAdvice(joined), provider: 'local' };
      }
      return { result: await generateLocalPersonalBuild(joined), provider: 'local' };
    },
    extractText: (result: any): string => {
      if (!result) return '';
      if (typeof result === 'string') return result;
      return String(result.result || '');
    },
    storage: {
      getItem: async (key: string) => {
        try {
          const raw = localStorage.getItem(key);
          return raw ? JSON.parse(raw) : null;
        } catch {
          return null;
        }
      },
      setItem: async (key: string, value: any) => {
        try {
          // Zaten JSON string olarak geldiyse çift-kodlama yapma.
          localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
        } catch { /* depolama kapalı */ }
      },
    },
  };
}

// Daima gerçek köprüyü kur (daha önce yüklü harici miniappsAI yoksa)
if (!(window as any).miniappsAI) {
  (window as any).miniappsAI = createAiBridge();
}

(window as any).AOT_AI = {
  getConfig: getAiConfig,
  saveConfig: saveAiConfig,
  getModeLabel: getAiModeLabel,
  testConnection: testGeminiConnection,
  defaultModel: DEFAULT_GEMINI_MODEL,
};
