/**
 * PvP kill bildirim rozeti.
 *
 * Bot feed'i tazelendiğinde (smart-scanner `pvp-feed-updated` olayı) son
 * birkaç dakikanın en yüksek fame'li kill'ini sol altta kısa bir rozetle
 * duyurur. Rozete tıklanınca PvP sekmesi açılır; aynı kill tekrar
 * gösterilmez (localStorage).
 */
import { escapeHtml } from './dom-utils';

const ANAHTAR = 'aot_kill_toast_last';
const GORUNME_MS = 10000;
const PENCERE_DK = 5;        // hedef pencere
const AZAMI_YAS_DK = 60;     // pencere boşsa en fazla bu yaşlı kill duyurulur

let rozet: HTMLElement | null = null;
let gizleZaman: ReturnType<typeof setTimeout> | undefined;

function rozetOlustur(): HTMLElement {
  if (rozet && document.body.contains(rozet)) return rozet;
  const el = document.createElement('div');
  el.id = 'aotKillToast';
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  el.tabIndex = 0;
  el.style.cssText = [
    'position:fixed', 'left:16px', 'bottom:16px', 'z-index:9998',
    'display:none', 'align-items:center', 'gap:10px', 'max-width:min(92vw,380px)',
    'padding:10px 12px', 'border-radius:10px',
    'border:1px solid rgba(255,180,77,0.45)', 'background:rgba(20,16,8,0.96)',
    'box-shadow:0 8px 24px rgba(0,0,0,0.45)', 'color:#ffedd5',
    'font:500 12px/1.45 system-ui,sans-serif', 'cursor:pointer',
    'transition:opacity .3s', 'opacity:0',
  ].join(';');
  el.addEventListener('click', () => {
    gizle();
    (document.querySelector('.tab-btn[data-tab="tab-pvp"]') as HTMLElement | null)?.click();
  });
  document.body.appendChild(el);
  rozet = el;
  return el;
}

function gizle(): void {
  const el = rozetOlustur();
  el.style.opacity = '0';
  clearTimeout(gizleZaman);
  gizleZaman = setTimeout(() => { el.style.display = 'none'; }, 320);
}

function goster(kill: any): void {
  const el = rozetOlustur();
  const killerAdi = escapeHtml(kill.killer || '?');
  const victimAdi = escapeHtml(kill.victim || '?');
  const killerIp = Number(kill.killerIP) || 0;
  const victimIp = Number(kill.victimIP) || 0;
  const fame = Number(kill.totalFame) || 0;
  const fameMetin = new Intl.NumberFormat('tr-TR').format(fame);

  el.innerHTML = `
    <span aria-hidden="true" style="font-size:16px">⚔️</span>
    <span style="flex:1">
      <span style="display:block;font-size:10px;font-weight:700;letter-spacing:.08em;color:#ffb84d">SON ${PENCERE_DK} DK · EN PAHALI KILL</span>
      <span style="display:block;font-weight:700;color:#fff">${killerAdi} <span style="color:#9ca3af;font-weight:500">(${killerIp} IP)</span> → ${victimAdi} <span style="color:#9ca3af;font-weight:500">(${victimIp} IP)</span></span>
      <span style="display:block;font-size:11px;color:#fcd34d">+${fameMetin} kill fame${kill.location ? ` · ${escapeHtml(kill.location)}` : ''}</span>
    </span>
    <span aria-hidden="true" style="color:#9ca3af;font-size:10px">aç →</span>
  `;
  el.style.display = 'flex';
  requestAnimationFrame(() => { el.style.opacity = '1'; });
  clearTimeout(gizleZaman);
  gizleZaman = setTimeout(gizle, GORUNME_MS);
}

/**
 * Feed içinden duyurulacak kill'i seçer: önce `fetchedAt`'ın PENCERE_DK
 * öncesinden sonra olanlardan en yüksek fame'li; yoksa AZAMI_YAS_DK içinde
 * en güncel kill.
 */
function adaySec(detail: any): any | null {
  if (!detail) return null;
  const havuz: any[] = Array.isArray(detail.servers)
    ? detail.servers
    : (detail.servers && typeof detail.servers === 'object'
        ? Object.values(detail.servers).flatMap((s: any) => (Array.isArray(s?.recentKills) ? s.recentKills : []))
        : (Array.isArray(detail.topKills) ? detail.topKills : []));

  const referans = Date.parse(detail.fetchedAt || '') || Date.now();
  const hedef = referans - PENCERE_DK * 60_000;
  const azami = referans - AZAMI_YAS_DK * 60_000;

  const zamanlilar = havuz.filter((k) => {
    const t = Date.parse(k?.timestamp || '');
    return Number.isFinite(t) && t >= hedef;
  });
  // Hedef pencere boşsa en güncel kill'e düşülür (azami yaş sınırıyla).
  const kaynak = zamanlilar.length ? zamanlilar : havuz.filter((k) => {
    const t = Date.parse(k?.timestamp || '');
    return Number.isFinite(t) && t >= azami;
  });
  if (!kaynak.length) return null;

  return kaynak.sort((a, b) => (Number(b.totalFame) || 0) - (Number(a.totalFame) || 0))[0];
}

function olumGosterildiMi(kill: any): boolean {
  try {
    const kayit = JSON.parse(localStorage.getItem(ANAHTAR) || 'null');
    if (kayit && kayit.id === String(kill.id || '') && Date.now() - kayit.at < 30 * 60_000) return true;
    localStorage.setItem(ANAHTAR, JSON.stringify({ id: String(kill.id || ''), at: Date.now() }));
  } catch { /* localStorage yoksa görmezden gel */ }
  return false;
}

window.addEventListener('pvp-feed-updated', (olay) => {
  try {
    const detail = (olay as CustomEvent).detail;
    const kill = adaySec(detail);
    if (!kill || olumGosterildiMi(kill)) return;
    goster(kill);
  } catch (hata) {
    console.warn('[Kill Toast] gösterilemedi:', hata);
  }
});

export {};
