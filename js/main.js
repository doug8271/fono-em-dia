/**
 * main.js — inicialização, navegação e roteamento por hash.
 */
import * as store from './store.js';
import * as D from './domain.js';
import * as auto from './auto.js';
import { $, esc, icon, avatar, toast } from './ui.js';
import { newApptDialog } from './dialogs.js';
import hoje from './views/hoje.js';
import agenda from './views/agenda.js';
import pacientes from './views/pacientes.js';
import paciente from './views/paciente.js';
import financeiro from './views/financeiro.js';
import plano from './views/plano.js';
import ajustes from './views/ajustes.js';

const ROUTES = { hoje, agenda, pacientes, paciente, financeiro, plano, ajustes };
const NAV = [
  ['hoje', 'Hoje', 'home'],
  ['agenda', 'Agenda', 'calendar'],
  ['pacientes', 'Pacientes', 'users'],
  ['financeiro', 'Financeiro', 'wallet'],
  ['ajustes', 'Ajustes', 'gear'],
];

const view = $('#view');
let current = { name: '', args: [], key: '' };
let cleanup = null;

function parseHash() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const name = ROUTES[parts[0]] ? parts[0] : 'hoje';
  return { name, args: parts.slice(1), key: parts.join('/') };
}

function renderNav() {
  const s = store.settings();
  const pending = D.pendingConfirmation().length;
  const active = current.name === 'paciente' || current.name === 'plano' ? 'pacientes' : current.name;
  $('#nav').innerHTML = `
    <a class="brand" href="#/hoje">
      <span class="brand-mark">${s.photo ? `<img src="${esc(s.photo)}" alt="">` : '<i></i>'}</span>
      <span class="brand-text"><b>Fono em Dia</b><small>${esc(s.name || 'Fonoaudiologia')}</small></span>
    </a>
    <button class="btn primary nav-new" data-new>${icon('plus')} <span>Agendar</span></button>
    <nav class="nav-links" aria-label="Seções">
      ${NAV.map(([id, label, ic]) => `
        <a href="#/${id}" class="${active === id ? 'on' : ''}" ${active === id ? 'aria-current="page"' : ''}>
          ${icon(ic, 20)}<span>${label}</span>${id === 'hoje' && pending ? `<em class="badge">${pending}</em>` : ''}
        </a>`).join('')}
    </nav>
    <div class="nav-foot">${syncBadge()}</div>`;
}

function syncBadge() {
  const c = store.cloudState();
  if (!c.configured) return `<a href="#/ajustes" class="sync off">${icon('cloud', 15)} Só neste aparelho</a>`;
  if (c.error) return `<a href="#/ajustes" class="sync err">${icon('cloud', 15)} Erro na nuvem</a>`;
  if (!c.email) return `<a href="#/ajustes" class="sync off">${icon('cloud', 15)} Entrar para sincronizar</a>`;
  return `<a href="#/ajustes" class="sync on">${icon('cloud', 15)} Sincronizado</a>`;
}

function render({ keepScroll = false } = {}) {
  const next = parseHash();
  const same = next.key === current.key;
  const y = window.scrollY;
  current = next;
  cleanup?.(); cleanup = null;
  renderNav();
  try {
    cleanup = ROUTES[current.name](view, ...current.args) || null;
  } catch (e) {
    console.error(e);
    view.innerHTML = `<div class="page"><div class="empty"><h2>Algo deu errado nesta tela</h2><p>${esc(e.message)}</p><a class="btn" href="#/hoje">Voltar ao início</a></div></div>`;
  }
  if (same || keepScroll) window.scrollTo(0, y); else window.scrollTo(0, 0);
}

// Re-renderiza quando os dados mudam — exceto se a pessoa estiver digitando na tela.
let pendingRender = false;
function onData() {
  const a = document.activeElement;
  if (a && view.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) { pendingRender = true; renderNav(); return; }
  render({ keepScroll: true });
}
view.addEventListener('focusout', () => {
  if (!pendingRender) return;
  setTimeout(() => {
    const a = document.activeElement;
    if (a && view.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
    pendingRender = false; render({ keepScroll: true });
  }, 50);
});

document.addEventListener('click', e => {
  if (e.target.closest('[data-new]')) newApptDialog({ kind: 'fixed' });
});

async function boot() {
  await store.init();
  store.onChange(onData);
  window.addEventListener('hashchange', () => render());
  render();
  // Guarda o endereço público do app para o link da agenda diária
  // (o agendador do GitHub não sabe onde o site está publicado).
  const here = auto.currentAppUrl();
  if (here && !store.settings().appUrl) store.saveSettings({ appUrl: here });
  // Reserva do envio diário: se ainda não saiu hoje, sai ao abrir o app.
  // Espera alguns segundos para a nuvem trazer o "já enviado" do agendador e não duplicar.
  let autoBusy = false;
  const tryAuto = async () => {
    if (autoBusy || document.hidden || store.cloudState().syncing) return;
    autoBusy = true;
    try { if (await auto.run()) toast('Agenda de hoje enviada para o seu WhatsApp.'); }
    catch (e) { console.warn('Envio automático falhou', e); }
    finally { autoBusy = false; }
  };
  setTimeout(tryAuto, 6000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(tryAuto, 3000); });
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}
boot();

export { avatar };
