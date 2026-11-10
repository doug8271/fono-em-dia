/**
 * Agenda — semana (grade de horários no computador, dia a dia no celular) e mês.
 */
import * as store from '../store.js';
import * as D from '../domain.js';
import * as WA from '../whatsapp.js';
import { $, esc, icon, colorOf, money } from '../ui.js';
import { apptDialog, newApptDialog, sendDialog } from '../dialogs.js';
import { apptRow, bindRows } from './hoje.js';

const state = { mode: 'week', day: D.today() };
const HOUR = 58; // px por hora

/** Distribui eventos sobrepostos em colunas. */
function layout(list) {
  const lanes = [];
  const out = [];
  list.forEach(o => {
    const s = D.toMin(o.time), e = s + Math.max(o.duration || 30, 20);
    let lane = lanes.findIndex(end => end <= s);
    if (lane < 0) { lane = lanes.length; lanes.push(e); } else lanes[lane] = e;
    out.push({ o, s, e, lane });
  });
  out.forEach(a => {
    a.cols = 1 + Math.max(...out.filter(b => b.s < a.e && a.s < b.e).map(b => b.lane));
  });
  return out;
}

function weekView(view) {
  const s = store.settings();
  const t = D.today();
  const ws = D.weekStart(state.day);
  const days = Array.from({ length: 7 }, (_, i) => D.addDays(ws, i));
  const occ = D.occurrences(ws, days[6], { includeCanceled: false });
  const timed = occ.filter(o => o.time);
  let h0 = Number(s.dayStart) || 7, h1 = Number(s.dayEnd) || 20;
  timed.forEach(o => { h0 = Math.min(h0, Math.floor(D.toMin(o.time) / 60)); h1 = Math.max(h1, Math.ceil((D.toMin(o.time) + (o.duration || 30)) / 60)); });
  const hours = Array.from({ length: h1 - h0 }, (_, i) => h0 + i);
  const now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes();
  const total = occ.reduce((a, o) => a + (Number(o.value) || 0), 0);
  const dayList = occ.filter(o => o.date === state.day);

  const ev = a => {
    const { o } = a;
    const p = store.get(o.patientId) || { name: 'Paciente removido' };
    const st = D.isPending(o) ? 'pending' : o.status;
    const short = (a.e - a.s) < 40;
    return `<button class="ev st-${st}${short ? ' short' : ''}" data-occ="${esc(o.id)}"
      style="top:${(a.s - h0 * 60) / 60 * HOUR}px;height:${Math.max((a.e - a.s) / 60 * HOUR - 3, 22)}px;left:calc(${a.lane / a.cols * 100}% + 2px);width:calc(${100 / a.cols}% - 4px);--c:${colorOf(p)}">
      <b>${esc(p.name)}</b><small>${esc(o.time)}${o.seriesId ? '' : ' · avulso'}${o.status === 'done' ? ' ✓' : o.status === 'missed' ? ' · faltou' : ''}</small></button>`;
  };

  return {
    title: `${D.dm(ws)} – ${D.dm(days[6])}`,
    sub: `${occ.length} atendimento${occ.length === 1 ? '' : 's'} · previsão ${money(total)}`,
    html: `
      <div class="daystrip" role="tablist" aria-label="Dias da semana">
        ${days.map(d => {
          const n = occ.filter(o => o.date === d).length;
          return `<button role="tab" aria-selected="${d === state.day}" class="${d === state.day ? 'on' : ''}${d === t ? ' today' : ''}" data-day="${d}">
            <small>${D.WD[D.wdOf(d)]}</small><b>${Number(d.slice(8))}</b><i>${n ? '•'.repeat(Math.min(n, 4)) : ''}</i></button>`;
        }).join('')}
      </div>

      <div class="daylist">
        <h3>${D.WD_LONG[D.wdOf(state.day)]}, ${D.dm(state.day)}</h3>
        ${dayList.length ? `<ul class="rows">${dayList.map(o => apptRow(o)).join('')}</ul>` : `<p class="empty-line">Nada marcado neste dia.</p>`}
        <button class="btn ghost block" data-add="${state.day}">${icon('plus')} Agendar neste dia</button>
      </div>

      <div class="grid-wrap">
        <div class="wk" style="--rows:${hours.length};--h:${HOUR}px">
          <div class="wk-corner"></div>
          ${days.map(d => `<div class="wk-head${d === t ? ' today' : ''}"><small>${D.WD[D.wdOf(d)]}</small><b>${Number(d.slice(8))}</b></div>`).join('')}
          <div class="wk-hours">${hours.map(h => `<span>${String(h).padStart(2, '0')}:00</span>`).join('')}</div>
          ${days.map(d => {
            const list = layout(timed.filter(o => o.date === d));
            const untimed = occ.filter(o => o.date === d && !o.time);
            return `<div class="wk-col${d === t ? ' today' : ''}" data-col="${d}">
              ${untimed.map(o => `<button class="ev untimed st-${o.status}" data-occ="${esc(o.id)}" style="--c:${colorOf(store.get(o.patientId))}"><b>${esc(D.patientName(o.patientId))}</b></button>`).join('')}
              ${list.map(ev).join('')}
              ${d === t && nowMin >= h0 * 60 && nowMin <= h1 * 60 ? `<i class="nowline" style="top:${(nowMin - h0 * 60) / 60 * HOUR}px"></i>` : ''}
            </div>`;
          }).join('')}
        </div>
      </div>`,
    occ,
    bind(root) {
      root.addEventListener('click', e => {
        const dayBtn = e.target.closest('[data-day]');
        if (dayBtn) { state.day = dayBtn.dataset.day; return agenda(view); }
        const add = e.target.closest('[data-add]');
        if (add) return newApptDialog({ date: add.dataset.add, kind: 'single' });
        const evBtn = e.target.closest('.ev[data-occ]');
        if (evBtn) { const o = occ.find(x => x.id === evBtn.dataset.occ); if (o) apptDialog(o); return; }
        const col = e.target.closest('[data-col]');
        if (col) {
          const y = e.clientY - col.getBoundingClientRect().top;
          const min = Math.round((h0 * 60 + y / HOUR * 60) / 30) * 30;
          newApptDialog({ date: col.dataset.col, time: D.fromMin(Math.min(min, 23 * 60 + 30)), kind: 'fixed' });
        }
      });
    },
    h0, HOUR,
  };
}

function monthView(view) {
  const t = D.today();
  const ms = D.monthStart(state.day), me = D.monthEnd(state.day);
  const gs = D.weekStart(ms);
  const weeks = Math.ceil((D.diffDays(gs, me) + 1) / 7);
  const ge = D.addDays(gs, weeks * 7 - 1);
  const occ = D.occurrences(gs, ge);
  const inMonth = occ.filter(o => o.date >= ms && o.date <= me);
  return {
    title: D.monthLabel(ms),
    sub: `${inMonth.length} atendimento${inMonth.length === 1 ? '' : 's'} no mês`,
    html: `
      <div class="mo">
        ${['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map(w => `<div class="mo-wd">${w}</div>`).join('')}
        ${Array.from({ length: weeks * 7 }, (_, i) => {
          const d = D.addDays(gs, i);
          const list = occ.filter(o => o.date === d);
          return `<button class="mo-day${d < ms || d > me ? ' out' : ''}${d === t ? ' today' : ''}" data-goto="${d}" aria-label="${D.dmy(d)}: ${list.length} atendimento(s)">
            <b>${Number(d.slice(8))}</b>
            <span class="mo-evs">${list.slice(0, 3).map(o => `<i style="--c:${colorOf(store.get(o.patientId))}" class="st-${D.isPending(o) ? 'pending' : o.status}">${esc(o.time || '')} ${esc(D.patientName(o.patientId).split(' ')[0])}</i>`).join('')}
            ${list.length > 3 ? `<em>+${list.length - 3}</em>` : ''}</span>
            ${list.length ? `<span class="mo-count">${list.length}</span>` : ''}
          </button>`;
        }).join('')}
      </div>`,
    occ,
    bind(root) {
      root.addEventListener('click', e => {
        const b = e.target.closest('[data-goto]');
        if (b) { state.day = b.dataset.goto; state.mode = 'week'; agenda(view); }
      });
    },
  };
}

export default function agenda(view, dateArg) {
  if (dateArg && /^\d{4}-\d{2}-\d{2}$/.test(dateArg)) {
    state.day = dateArg; state.mode = 'week';
    history.replaceState(null, '', '#/agenda');
  }
  const v = state.mode === 'week' ? weekView(view) : monthView(view);
  const prev = view.querySelector('.grid-wrap')?.scrollTop;

  view.innerHTML = `
    <div class="page page-agenda">
      <header class="page-head">
        <div>
          <p class="eyebrow">Agenda</p>
          <h1>${esc(v.title)}</h1>
          <p class="muted">${esc(v.sub)}</p>
        </div>
        <div class="toolbar">
          <div class="pager">
            <button class="icon-btn" data-nav="-1" aria-label="Anterior">${icon('left')}</button>
            <button class="btn small" data-nav="0">Hoje</button>
            <button class="icon-btn" data-nav="1" aria-label="Próximo">${icon('right')}</button>
          </div>
          <div class="seg small">
            <label><input type="radio" name="mode" value="week"${state.mode === 'week' ? ' checked' : ''}><span>Semana</span></label>
            <label><input type="radio" name="mode" value="month"${state.mode === 'month' ? ' checked' : ''}><span>Mês</span></label>
          </div>
          ${state.mode === 'week' ? `<button class="btn wa small" data-send>${icon('wa', 16)} Enviar semana</button>` : ''}
        </div>
      </header>
      ${v.html}
    </div>`;

  const root = view.firstElementChild;
  v.bind(root);
  bindRows(root, v.occ);
  root.addEventListener('click', e => {
    const nav = e.target.closest('[data-nav]');
    if (nav) {
      const n = Number(nav.dataset.nav);
      state.day = n === 0 ? D.today() : state.mode === 'week' ? D.addDays(state.day, 7 * n) : D.addMonths(state.day, n);
      return agenda(view);
    }
    if (e.target.closest('[data-send]')) {
      sendDialog({ title: 'Agenda da semana', text: WA.weekMessage(D.weekStart(state.day)), phone: store.settings().phone, phoneLabel: 'Seu WhatsApp' });
    }
  });
  root.addEventListener('change', e => {
    if (e.target.name === 'mode') { state.mode = e.target.value; agenda(view); }
  });

  // posiciona a grade perto do horário atual / primeiro atendimento
  const wrap = view.querySelector('.grid-wrap');
  if (wrap) {
    if (prev != null) wrap.scrollTop = prev;
    else {
      const firstEv = v.occ.filter(o => o.time).map(o => D.toMin(o.time)).sort((a, b) => a - b)[0];
      const target = firstEv ?? 8 * 60;
      wrap.scrollTop = Math.max(0, (target - v.h0 * 60) / 60 * v.HOUR - 20);
    }
  }
}
