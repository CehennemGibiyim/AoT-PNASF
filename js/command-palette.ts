// AoT-PNASF — Hızlı Komut Paleti (Ctrl+K / Cmd+K)
//
// Tüm sekmelere ve eşya aramasına klavyeden anında geçiş sağlar.
// Escape ile kapanır, ↑/↓ ile gezinir, Enter ile açar.

import { escapeHtml } from './dom-utils';

interface PaletteItem {
  label: string;
  sub: string;
  icon: string;
  action: () => void;
}

const MODAL_ID = 'aotCmdPalette';
let isOpen = false;
let activeIdx = 0;
let currentResults: PaletteItem[] = [];

function tabItems(): PaletteItem[] {
  const btns = Array.from(document.querySelectorAll<HTMLButtonElement>('.tab-btn[data-tab]'));
  return btns.map((btn) => {
    const tabId = btn.dataset.tab || '';
    const text = (btn.textContent || tabId).trim();
    return {
      label: text,
      sub: 'Sekmeye git',
      icon: 'fa-arrow-right',
      action: () => {
        btn.click();
        closePalette();
      },
    };
  });
}

function quickItems(q: string): PaletteItem[] {
  const list: any[] = (window as any).AO_ITEMS || [];
  if (!q || q.length < 2 || !list.length) return [];
  const lower = q.toLowerCase();
  const out: PaletteItem[] = [];
  for (const item of list) {
    const tr = String(item.tr || '');
    const en = String(item.en || '');
    const id = String(item.id || '');
    if (tr.toLowerCase().includes(lower) || en.toLowerCase().includes(lower) || id.toLowerCase().includes(lower)) {
      const display = tr || en || id;
      out.push({
        label: display,
        sub: `${id}${en && en !== display ? ` · ${en}` : ''}`,
        icon: 'fa-magnifying-glass',
        action: () => {
          closePalette();
          const homeBtn = document.querySelector<HTMLButtonElement>('.tab-btn[data-tab="tab-home"]');
          homeBtn?.click();
          const inp = document.getElementById('quickSearchInput') as HTMLInputElement | null;
          const btn = document.getElementById('quickSearchBtn') as HTMLButtonElement | null;
          if (inp) {
            inp.value = display;
            inp.focus();
            btn?.click();
          }
        },
      });
      if (out.length >= 12) break;
    }
  }
  return out;
}

function ensureModal(): HTMLElement {
  let root = document.getElementById(MODAL_ID);
  if (root) return root;

  root = document.createElement('div');
  root.id = MODAL_ID;
  root.style.cssText = 'position:fixed;inset:0;z-index:10000;display:none;align-items:flex-start;justify-content:center;padding-top:12vh;background:rgba(0,0,0,0.65);backdrop-filter:blur(4px);';
  root.innerHTML = `
    <div role="dialog" aria-modal="true" aria-label="Hızlı arama" style="width:min(92vw,540px);background:#12161f;border:1px solid rgba(212,175,55,0.4);border-radius:14px;box-shadow:0 24px 60px rgba(0,0,0,0.65);overflow:hidden;">
      <div style="display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid rgba(255,255,255,0.08);">
        <i class="fa-solid fa-magnifying-glass" style="color:var(--accent);font-size:14px"></i>
        <input id="aotCmdInput" type="search" autocomplete="off" placeholder="Sekme veya eşya ara… (Esc ile kapat)"
          style="flex:1;background:transparent;border:0;outline:none;color:#fff;font-size:14px;">
        <kbd style="font-size:10px;color:#888;border:1px solid #333;border-radius:4px;padding:2px 5px;">ESC</kbd>
      </div>
      <div id="aotCmdList" style="max-height:52vh;overflow-y:auto;padding:6px;"></div>
    </div>
  `;
  document.body.appendChild(root);

  root.addEventListener('click', (e) => {
    if (e.target === root) closePalette();
  });

  const inp = root.querySelector<HTMLInputElement>('#aotCmdInput');
  inp?.addEventListener('input', () => {
    activeIdx = 0;
    render(inp.value);
  });
  inp?.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      activeIdx = Math.min(currentResults.length - 1, activeIdx + 1);
      renderHighlight();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeIdx = Math.max(0, activeIdx - 1);
      renderHighlight();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      currentResults[activeIdx]?.action();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closePalette();
    }
  });

  return root;
}

function render(query: string): void {
  const listEl = document.getElementById('aotCmdList');
  if (!listEl) return;
  const q = query.trim().toLowerCase();
  const tabs = tabItems().filter((t) => !q || t.label.toLowerCase().includes(q));
  const items = q.length >= 2 ? quickItems(q) : [];
  currentResults = [...tabs, ...items];

  if (!currentResults.length) {
    listEl.innerHTML = `<div style="padding:18px;text-align:center;color:#888;font-size:12.5px;">Sonuç bulunamadı.</div>`;
    return;
  }

  listEl.innerHTML = currentResults.map((r, i) => `
    <button type="button" data-cmd-idx="${i}" style="width:100%;display:flex;align-items:center;gap:10px;padding:9px 11px;border:0;border-radius:8px;background:${i === activeIdx ? 'rgba(212,175,55,0.16)' : 'transparent'};color:#eee;cursor:pointer;text-align:left;">
      <i class="fa-solid ${escapeHtml(r.icon)}" style="color:var(--accent);width:16px;text-align:center;font-size:12px"></i>
      <span style="flex:1;min-width:0">
        <span style="display:block;font-size:13px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(r.label)}</span>
        <span style="display:block;font-size:10.5px;color:#888;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(r.sub)}</span>
      </span>
    </button>
  `).join('');

  listEl.querySelectorAll<HTMLButtonElement>('[data-cmd-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.cmdIdx);
      currentResults[idx]?.action();
    });
  });
}

function renderHighlight(): void {
  const buttons = document.querySelectorAll<HTMLButtonElement>('#aotCmdList [data-cmd-idx]');
  buttons.forEach((b, i) => {
    b.style.background = i === activeIdx ? 'rgba(212,175,55,0.16)' : 'transparent';
    if (i === activeIdx) b.scrollIntoView({ block: 'nearest' });
  });
}

export function openPalette(): void {
  const root = ensureModal();
  isOpen = true;
  root.style.display = 'flex';
  const inp = document.getElementById('aotCmdInput') as HTMLInputElement | null;
  if (inp) {
    inp.value = '';
    activeIdx = 0;
    render('');
    setTimeout(() => inp.focus(), 10);
  }
}

export function closePalette(): void {
  const root = document.getElementById(MODAL_ID);
  if (root) root.style.display = 'none';
  isOpen = false;
}

window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    if (isOpen) closePalette();
    else openPalette();
  } else if (e.key === 'Escape' && isOpen) {
    closePalette();
  }
});

(window as any).openCommandPalette = openPalette;
