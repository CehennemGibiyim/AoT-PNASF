/**
 * DOM yardımcıları — dış kaynaklı metinler innerHTML'e verilmeden önce
 * kaçış yapmak için.
 *
 * PvP feed'i (gameinfo API), AI analiz metni ve haber bandı gibi yerlerde
 * veri tarayıcıdan gelir; ham olarak şablonlara gömülürse XSS açığı oluşur.
 * Tüm modüller bu yardımcıları kullanır.
 */

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Metni HTML güvenli hâle getirir (`<`, `>`, `&`, `"`, `'` kaçırılır). */
export function escapeHtml(deger: unknown): string {
  if (deger === null || deger === undefined) return '';
  return String(deger).replace(/[&<>"']/g, (karakter) => HTML_ESCAPES[karakter]);
}

/**
 * Yalnızca http/https URL'lerine izin verir; başka bir şema
 * (javascript:, data: vb.) gelirse null döner.
 */
export function safeHttpUrl(deger: unknown): string | null {
  if (typeof deger !== 'string') return null;
  const url = deger.trim();
  if (!/^https?:\/\/[^\s"'<>]+$/i.test(url)) return null;
  return url;
}

/**
 * Oyun varlık kimliklerini (eşya/siyah büyüsü Type değeri) URL ve öznitelik
 * güvenli karakterlere indirger. Örn: "T6_2H_CLAYMORE@1".
 */
export function sanitizeAssetId(deger: unknown): string {
  if (deger === null || deger === undefined) return '';
  return String(deger).replace(/[^A-Za-z0-9_@.-]/g, '');
}
