/**
 * Hoje — a tela de rotina: o que confirmar, o dia, lembretes de amanhã e a semana.
 */
import * as store from '../store.js';
import * as D from '../domain.js';
import * as WA from '../whatsapp.js';
import { $, esc, icon, avatar, money, toast } from '../ui.js';
import { apptDialog, sendDialog, newApptDialog } from '../dialogs.js';

export function apptRow(o, { showDate = false, quick = false } = {}) {
  const p = store.get(o.patientId) || { name: 'Paciente removido' };
  const st = D.isPending(o) ? 'pending' : o.status;
  return `
    <li class="row st-${st}" data-occ="${esc(o.id)}">
      <button class="row-main" data-open>
        <span class="row-time">${showDate ? `<small>${D.WD[D.wdOf(o.date)]} ${D.dm(o.date)}</small>` : ''}${esc(o.time || '—')}</span>
        ${avatar(p, 38)}
        <span class="row-text">
          <b>${esc(p.name)}</b>
          <small>${o.seriesId ? 'Horário fixo' : 'Avulso'}${o.duration ? ` · ${o.duration} min` : ''}${o.status === 'done' ? ' · realizado' : o.status === 'missed' ? ' · faltou' : ''}${o.notes ? ' · com evolução' : ''}</small>
        </span>
      </button>
      ${quick ? `
        <span class="row-quick">
          <button class="q ok" data-quick="done" title="Realizado" aria-label="Marcar ${esc(p.name)} como realizado">${icon('check')}</button>
          <button class="q bad" data-quick="missed" title="Faltou" aria-label="Marcar ${esc(p.name)} como falta">${icon('x')}</button>
        </span>` : `<span class="row-val">${o.paid ? '<i class="dot ok" title="Pago"></i>' : ''}${money(o.value)}</span>`}
    </li>`;
}

/** Liga os cliques de uma lista de atendimentos renderizada com apptRow. */
export function bindRows(root, list) {
  const byId = new Map(list.map(o => [o.id, o]));
  root.addEventListener('click', e => {
    const li = e.target.closest('[data-occ]');
    if (!li) return;
    const occ = byId.get(li.dataset.occ);
    if (!occ) return;
    const q = e.target.closest('[data-quick]');
    if (q) { D.setStatus(occ, q.dataset.quick); toast(q.dataset.quick === 'done' ? 'Marcado como realizado.' : 'Falta registrada.'); }
    else if (e.target.closest('[data-open]')) apptDialog(occ);
  });
}

export default function hoje(view) {
  const s = store.settings();
  const t = D.today();
  const now = new Date();
  const ws = D.weekStart(t);
  const todayList = D.occurrences(t, t);
  const pend = D.pendingConfirmation();
  const tomorrow = D.addDays(t, 1);
  const tomorrowList = D.occurrences(tomorrow, tomorrow).filter(o => o.status === 'scheduled');
  const week = D.occurrences(ws, D.addDays(ws, 6));
  const fin = D.finance(D.monthStart(t), D.monthEnd(t));
  const h = now.getHours();
  const hello = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  const first = (s.name || '').split(' ')[0];
  const nowMin = h * 60 + now.getMinutes();
  const next = todayList.find(o => o.status === 'scheduled' && D.toMin(o.time) + (o.duration || 0) >= nowMin);
  const all = [...pend, ...todayList, ...tomorrowList];

  view.innerHTML = `
    <div class="page">
      <header class="hero">
        <div>
          <p class="eyebrow">${D.WD_LONG[now.getDay()]}, ${now.getDate()} de ${D.MONTHS[now.getMonth()]}</p>
          <h1>${hello}${first ? `, <em>${esc(first)}</em>` : ''}.</h1>
          <p class="lede">${todayList.length
            ? `Você tem <b>${todayList.length} atendimento${todayList.length > 1 ? 's' : ''}</b> hoje${next ? ` — o próximo é <b>${esc(D.patientName(next.patientId))}</b> às ${esc(next.time)}` : ''}.`
            : 'Nenhum atendimento marcado para hoje.'}</p>
        </div>
        <div class="hero-actions">
          <button class="btn wa" data-week>${icon('wa')} Minha semana no WhatsApp</button>
          <button class="btn" data-new>${icon('plus')} Agendar</button>
        </div>
      </header>

      ${!store.all('patient').length ? `
        <section class="card welcome">
          <h2>Vamos começar?</h2>
          <p>Cadastre os pacientes e os horários fixos de cada um. A agenda, os lembretes e o financeiro se montam sozinhos a partir daí.</p>
          <div class="btn-row"><a class="btn primary" href="#/pacientes">Cadastrar pacientes</a><a class="btn ghost" href="#/ajustes">Trazer dados do app antigo</a></div>
        </section>` : ''}

      ${pend.length ? `
        <section class="card attention">
          <div class="card-head"><h2>Para confirmar <span class="count">${pend.length}</span></h2><p>Atendimentos que já passaram: aconteceram?</p></div>
          <ul class="rows">${pend.slice(0, 12).map(o => apptRow(o, { showDate: true, quick: true })).join('')}</ul>
          ${pend.length > 12 ? `<p class="hint">+ ${pend.length - 12} mais antigos. Confirme estes para ver os próximos.</p>` : ''}
        </section>` : ''}

      <div class="cols">
        <section class="card">
          <div class="card-head"><h2>Hoje</h2><a href="#/agenda" class="link">Ver agenda</a></div>
          ${todayList.length ? `<ul class="rows">${todayList.map(o => apptRow(o, { quick: o.status === 'scheduled' && D.toMin(o.time) <= nowMin })).join('')}</ul>`
            : `<p class="empty-line">Dia livre. Aproveite para pôr as evoluções em dia.</p>`}
        </section>

        <div class="stack">
          <section class="card">
            <div class="card-head"><h2>Lembretes de amanhã</h2></div>
            ${tomorrowList.length ? `<ul class="rows compact">${tomorrowList.map(o => {
              const p = store.get(o.patientId) || {};
              return `<li class="row"><span class="row-time">${esc(o.time)}</span><span class="row-text"><b>${esc(p.name)}</b><small>${esc(p.guardian || 'sem responsável cadastrado')}</small></span>
                <a class="btn wa small" target="_blank" rel="noopener" href="${esc(WA.waLink(p.phone, WA.reminderMessage(o)))}">${icon('wa', 16)} Lembrar</a></li>`;
            }).join('')}</ul>` : `<p class="empty-line">Sem atendimentos amanhã.</p>`}
          </section>

          <section class="card">
            <div class="card-head"><h2>Esta semana</h2><span class="muted">${D.dm(ws)} – ${D.dm(D.addDays(ws, 6))}</span></div>
            <div class="weekbars">
              ${Array.from({ length: 7 }, (_, i) => {
                const d = D.addDays(ws, i);
                const n = week.filter(o => o.date === d).length;
                const max = Math.max(1, ...Array.from({ length: 7 }, (_, j) => week.filter(o => o.date === D.addDays(ws, j)).length));
                return `<a href="#/agenda/${d}" class="wb${d === t ? ' today' : ''}" title="${n} atendimento(s)"><i style="height:${Math.round(n / max * 100)}%"></i><b>${n || ''}</b><span>${D.WD[D.wdOf(d)]}</span></a>`;
              }).join('')}
            </div>
          </section>

          <section class="card">
            <div class="card-head"><h2>${D.MONTHS[now.getMonth()][0].toUpperCase() + D.MONTHS[now.getMonth()].slice(1)}</h2><a href="#/financeiro" class="link">Financeiro</a></div>
            <dl class="kpis mini">
              <div><dt>Realizado</dt><dd>${money(fin.billed)}</dd></div>
              <div><dt>Recebido</dt><dd class="ok">${money(fin.received)}</dd></div>
              <div><dt>A receber</dt><dd class="${fin.open ? 'warn' : ''}">${money(fin.open)}</dd></div>
            </dl>
          </section>
        </div>
      </div>
    </div>`;

  bindRows(view.firstElementChild, all);
  $('[data-week]', view).addEventListener('click', () => {
    // domingo já mostra a semana seguinte
    const base = now.getDay() === 0 ? D.addDays(ws, 7) : ws;
    sendDialog({ title: 'Agenda da semana', text: WA.weekMessage(base), phone: s.phone, phoneLabel: 'Seu WhatsApp' });
  });
}
