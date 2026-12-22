// AoT-PNASF — Merkezi Albion Online yapılandırması (tek gerçek kaynak)
//
// Sunucu alan adları, GameInfo API adresleri, pazar vergi oranları ve
// Premium altın paketleri tüm modüllerde buradan okunur; böylece
// `www.albion-online-data.com` veya eski 2.500 altın gibi sapmalar önlenir.

export type ServerKey = 'europe' | 'americas' | 'asia';

export interface ServerConfig {
  key: ServerKey;
  archiveKey: 'eu' | 'us' | 'asia';
  badge: string;
  label: string;
  aodpDomain: string;
  gameInfoBase: string;
}

export const ALBION_SERVERS: Record<ServerKey, ServerConfig> = {
  europe: {
    key: 'europe',
    archiveKey: 'eu',
    badge: 'EU',
    label: '🌍 Avrupa (EU)',
    aodpDomain: 'europe.albion-online-data.com',
    gameInfoBase: 'https://gameinfo-ams.albiononline.com/api/gameinfo',
  },
  americas: {
    key: 'americas',
    archiveKey: 'us',
    badge: 'NA',
    label: '🌎 Amerika (NA)',
    aodpDomain: 'west.albion-online-data.com',
    gameInfoBase: 'https://gameinfo.albiononline.com/api/gameinfo',
  },
  asia: {
    key: 'asia',
    archiveKey: 'asia',
    badge: 'AS',
    label: '🌏 Asya (Asia)',
    aodpDomain: 'east.albion-online-data.com',
    gameInfoBase: 'https://gameinfo-sgp.albiononline.com/api/gameinfo',
  },
};

export const MARKET_TAX = {
  premiumDirectSell: 0.04,    // Alış emrine anında satış (%4)
  premiumSellOrder: 0.065,    // Satış emri (%4 vergi + %2.5 kurulum)
  normalDirectSell: 0.08,     // Premiumsuz anında satış (%8)
  normalSellOrder: 0.105,     // Premiumsuz satış emri (%8 vergi + %2.5 kurulum)
} as const;

export const PREMIUM_PACKAGES = [
  { days: 30, gold: 3750, label: '30g' },
  { days: 90, gold: 10500, label: '90g' },
  { days: 180, gold: 19500, label: '180g' },
  { days: 360, gold: 36000, label: '360g' },
] as const;

export function getActiveServerKey(): ServerKey {
  const raw = String(
    (window as any).AppConfig?.server ||
    (() => { try { return localStorage.getItem('aot-server') || ''; } catch { return ''; } })() ||
    'europe'
  ).toLowerCase();
  if (raw === 'americas' || raw === 'us' || raw === 'west' || raw === 'na') return 'americas';
  if (raw === 'asia' || raw === 'east' || raw === 'sgp' || raw === 'as') return 'asia';
  return 'europe';
}

export function getAlbionApiDomain(server?: string): string {
  if (server && server in ALBION_SERVERS) {
    return ALBION_SERVERS[server as ServerKey].aodpDomain;
  }
  const active = getActiveServerKey();
  if (ALBION_SERVERS[active]) return ALBION_SERVERS[active].aodpDomain;
  const marked = (window as any)._albionApiDomain;
  if (typeof marked === 'string' && /^(europe|west|east)\.albion-online-data\.com$/.test(marked)) {
    return marked;
  }
  return ALBION_SERVERS.europe.aodpDomain;
}

export function getGameInfoBase(server?: string): string {
  if (server && server in ALBION_SERVERS) {
    return ALBION_SERVERS[server as ServerKey].gameInfoBase;
  }
  return ALBION_SERVERS[getActiveServerKey()].gameInfoBase;
}

export function getArchiveServerKey(server?: string): 'eu' | 'us' | 'asia' {
  if (server && server in ALBION_SERVERS) {
    return ALBION_SERVERS[server as ServerKey].archiveKey;
  }
  return ALBION_SERVERS[getActiveServerKey()].archiveKey;
}

export function formatRelativeTimeTr(isoOrMs: string | number | null | undefined): string {
  if (!isoOrMs) return '';
  const ts = typeof isoOrMs === 'number' ? isoOrMs : Date.parse(String(isoOrMs));
  if (!Number.isFinite(ts) || ts <= 0) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'az önce';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} dk önce`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} sa önce`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay} gün önce`;
}

// Global köprü: klasik script'ler ve eski modüller için tek erişim noktası.
(window as any).AOTConfig = {
  SERVERS: ALBION_SERVERS,
  MARKET_TAX,
  PREMIUM_PACKAGES,
  getActiveServerKey,
  getAlbionApiDomain,
  getGameInfoBase,
  getArchiveServerKey,
  formatRelativeTimeTr,
};
