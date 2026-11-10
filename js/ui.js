/**
 * ui.js — utilitários de interface: escape, formatação, ícones, modal, toast.
 */

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));
export const $ = (sel, el = document) => el.querySelector(sel);
export const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

export const money = v => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const parseMoney = s => {
  const n = parseFloat(String(s ?? '').replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};

/* ── Ícones (traço fino, 24x24) ───────────────────────── */
const P = {
  home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5 10v10h14V10"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.4 3.2-5.5 6.5-5.5s5.9 2.100 6.500 5.500"/><path d="M16 4.800a3.500 3.500 0 0 1 0 6.400M18.500 14.900c1.600.800 2.700 2.500 3 5.100"/>',
  wallet: '<path d="M3 7.500A2.500 2.500 0 0 1 5.500 5H18v4"/><rect x="3" y="7" width="18" height="13" rx="2"/><circle cx="16.500" cy="13.500" r="1.200"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.900 4.900 7 7M17 17l2.100 2.100M4.900 19.100 7 17M17 7l2.100-2.100"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  left: '<path d="m14.500 5-7 7 7 7"/>',
  right: '<path d="m9.500 5 7 7-7 7"/>',
  repeat: '<path d="M4 11V9a3 3 0 0 1 3-3h11l-3-3M20 13v2a3 3 0 0 1-3 3H6l3 3"/>',
  wa: '<path d="M4 20l1.300-4.200A8 8 0 1 1 8.400 19L4 20z"/><path d="M9 9.500c0 3 2.500 5.500 5.500 5.500l1-1.500-2-1-.800.800c-.900-.400-1.600-1.100-2-2l.800-.800-1-2L9 9.500z"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="m13.500 6.500 4 4"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  print: '<path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
  clip: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2.500h6V4M9 10h6M9 14h6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.500-3.500"/>',
  cloud: '<path d="M7 18a4.500 4.500 0 0 1-.500-9A6 6 0 0 1 18 10.500a3.800 3.800 0 0 1-.500 7.500H7z"/>',
  moon: '<path d="M20 14.500A8 8 0 0 1 9.500 4 8 8 0 1 0 20 14.500z"/>',
  down: '<path d="m5 9.500 7 7 7-7"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.500 2"/>',
  note: '<path d="M5 3h10l4 4v14H5z"/><path d="M9 12h6M9 16h6M14 3v5h5"/>',
  download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  upload: '<path d="M12 16V5M7 9l5-5 5 5M5 20h14"/>',
  camera: '<path d="M4 8h3l1.500-2.500h7L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.500"/>',
};
export const icon = (name, size = 18) =>
  `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;

/* ── Avatar do paciente ───────────────────────────────── */
export const PALETTE = ['#b3246f', '#1d7f6e', '#c2622d', '#4a5fc1', '#8a4fb0', '#2f8a3e', '#b8892a', '#c4424f', '#2b7fa3', '#6b6f2a'];
export const colorOf = p => PALETTE[(p?.color ?? 0) % PALETTE.length];
export const initials = name => String(name || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
export function avatar(p, size = 40) {
  const st = `width:${size}px;height:${size}px;font-size:${Math.round(size * 0.380)}px;--c:${colorOf(p)}`;
  return p?.photo
    ? `<span class="avatar" style="${st}"><img src="${esc(p.photo)}" alt=""></span>`
    : `<span class="avatar" style="${st}">${esc(initials(p?.name))}</span>`;
}

/* ── Toast ────────────────────────────────────────────── */
let toastTimer;
export function toast(msg, type = '') {
  const el = $('#toast');
  el.textContent = msg;
  el.className = 'toast show' + (type ? ' ' + type : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

/* ── Modal / folha ────────────────────────────────────── */
export function modal({ title, body, footer = '', wide = false, onMount }) {
  const root = $('#modal-root');
  const wrap = document.createElement('div');
  wrap.className = 'modal-overlay';
  wrap.innerHTML = `
    <div class="modal${wide ? ' wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <header class="modal-head">
        <h2>${esc(title)}</h2>
        <button class="icon-btn" data-close aria-label="Fechar">${icon('x')}</button>
      </header>
      <div class="modal-body">${body}</div>
      ${footer ? `<footer class="modal-foot">${footer}</footer>` : ''}
    </div>`;
  const close = () => { wrap.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = e => { if (e.key === 'Escape' && root.lastElementChild === wrap) close(); };
  wrap.addEventListener('mousedown', e => { if (e.target === wrap) close(); });
  wrap.addEventListener('click', e => { if (e.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', onKey);
  root.appendChild(wrap);
  onMount?.(wrap, close);
  return close;
}

export function confirmDialog(message, { ok = 'Confirmar', danger = false, title = 'Confirmar' } = {}) {
  return new Promise(resolve => {
    let done = false;
    const finish = v => { if (!done) { done = true; resolve(v); } };
    modal({
      title,
      body: `<p class="confirm-text">${esc(message)}</p>`,
      footer: `<button class="btn ghost" data-close>Voltar</button><button class="btn ${danger ? 'danger' : 'primary'}" data-ok>${esc(ok)}</button>`,
      onMount(el, close) {
        $('[data-ok]', el).addEventListener('click', () => { finish(true); close(); });
        el.addEventListener('click', e => { if (e.target.closest('[data-close]') || e.target === el) finish(false); });
      },
    });
  });
}

/* ── Foto → miniatura quadrada leve ───────────────────────
   320×320 é nítido até em tela de celular de alta densidade no maior
   tamanho em que a foto aparece (76px × 3 ≈ 228px, com folga).
   WebP (≈ 12–25 KB por foto) com reserva em JPEG em navegadores antigos:
   cerca de 50 fotos por megabyte. */
export const PHOTO_SIZE = 320;
export function fileToThumb(file, size = PHOTO_SIZE) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\//.test(file.type || 'image/')) return reject(new Error('Escolha um arquivo de imagem.'));
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Não consegui ler essa imagem.')); };
    img.onload = () => {
      URL.revokeObjectURL(url);
      // recorte quadrado no centro (a orientação da câmera já vem aplicada pelo navegador)
      const side = Math.min(img.naturalWidth, img.naturalHeight);
      const sx = (img.naturalWidth - side) / 2, sy = (img.naturalHeight - side) / 2;
      // reduz em etapas de no máximo 1/2 para não serrilhar fotos grandes da câmera
      let src = img, sw = side, sh = side, cur = side;
      let sxx = sx, syy = sy;
      while (cur / 2 > size) {
        cur = Math.round(cur / 2);
        const step = document.createElement('canvas');
        step.width = step.height = cur;
        const sc = step.getContext('2d');
        sc.imageSmoothingQuality = 'high';
        sc.drawImage(src, sxx, syy, sw, sh, 0, 0, cur, cur);
        src = step; sxx = 0; syy = 0; sw = sh = cur;
      }
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, size, size); // PNG transparente não fica preto
      ctx.drawImage(src, sxx, syy, sw, sh, 0, 0, size, size);
      const webp = c.toDataURL('image/webp', 0.8);
      resolve(webp.startsWith('data:image/webp') ? webp : c.toDataURL('image/jpeg', 0.82));
    };
    img.src = url;
  });
}

/** Tamanho aproximado (bytes) de um data URL em base64. */
export const dataUrlBytes = s => (s ? Math.round((s.length - s.indexOf(',') - 1) * 3 / 4) : 0);
export const fmtBytes = n => n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;

/** Abre o seletor de foto (no celular oferece câmera ou galeria) e devolve a miniatura. */
export function pickPhoto() {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = () => {
      const f = input.files[0];
      if (!f) return resolve(null);
      fileToThumb(f).then(resolve, reject);
    };
    input.click();
  });
}

export function download(filename, text, mime = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: mime }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** Imprime apenas o HTML informado. */
export function printHtml(html) {
  const root = $('#print-root');
  root.innerHTML = html;
  const clean = () => { root.innerHTML = ''; window.removeEventListener('afterprint', clean); };
  window.addEventListener('afterprint', clean);
  window.print();
}
