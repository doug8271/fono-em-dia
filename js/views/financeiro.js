/**
 * Financeiro — contabilidade do mês: realizado, recebido, a receber e previsão.
 */
import * as store from '../store.js';
import * as D from '../domain.js';
import * as WA from '../whatsapp.js';
import { $, esc, icon, avatar, money, toast, download } from '../ui.js';
import { apptDialog, sendDialog } from '../dialogs.js';

const state = { month: D.monthStart(D.today()) };

export default function financeiro(view) {
  const from = state.month, to = D.monthEnd(from), t = D.today();
  const f = D.finance(from, to);
  const pct = f.billed ? Math.round(f.received / f.billed * 100) : 0;

  view.innerHTML = `
    <div class="page">
      <header class="page-head">
        <div><p class="eyebrow">Financeiro</p><h1>${esc(D.monthLabel(from))}</h1>
          <p class="muted">${f.done} sess${f.done === 1 ? 'ão realizada' : 'ões realizadas'}${f.missed ? ` · ${f.missed} falta${f.missed > 1 ? 's' : ''}` : ''}</p></div>
        <div class="toolbar">
          <div class="pager">
            <button class="icon-btn" data-nav="-1" aria-label="Mês anterior">${icon('left')}</button>
            <button class="btn small" data-nav="0">Este mês</button>
            <button class="icon-btn" data-nav="1" aria-label="Próximo mês">${icon('right')}</button>
          </div>
          <button class="btn small ghost" data-csv>${icon('download', 16)} Planilha (CSV)</button>
        </div>
      </header>

      <section class="card">
        <dl class="kpis">
          <div><dt>Realizado</dt><dd>${money(f.billed)}</dd><small>o que já foi atendido</small></div>
          <div><dt>Recebido</dt><dd class="ok">${money(f.received)}</dd><small>${pct}% do realizado</small></div>
          <div><dt>A receber</dt><dd class="${f.open ? 'warn' : ''}">${money(f.open)}</dd><small>sessões em aberto</small></div>
          <div><dt>Ainda previsto</dt><dd>${money(f.forecast)}</dd><small>agendado e não confirmado</small></div>
        </dl>
        <div class="meter" role="img" aria-label="${pct}% recebido"><i style="width:${pct}%"></i></div>
        ${f.pending ? `<p class="hint warn-text">${f.pending > 1 ? `${f.pending} atendimentos deste mês já passaram e ainda não foram confirmados.` : '1 atendimento deste mês já passou e ainda não foi confirmado.'} <a class="link" href="#/hoje">Confirmar agora</a></p>` : ''}
      </section>

      <section class="card">
        <div class="card-head"><h2>Por paciente</h2></div>
        ${f.rows.filter(r => r.sessions).length ? `<div class="table-wrap"><table class="table">
          <thead><tr><th>Paciente</th><th class="num">Sessões</th><th class="num">Total</th><th class="num">Em aberto</th><th></th></tr></thead>
          <tbody>${f.rows.filter(r => r.sessions).map(r => {
            const p = store.get(r.patientId) || { name: 'Paciente removido' };
            return `<tr>
              <td><a class="pt-cell" href="#/paciente/${esc(r.patientId)}/financeiro">${avatar(p, 30)}<span>${esc(p.name)}</span></a></td>
              <td class="num">${r.sessions}</td><td class="num">${money(r.billed)}</td>
              <td class="num ${r.open ? 'warn' : 'ok'}">${r.open ? money(r.open) : 'quitado'}</td>
              <td class="actions">
                ${r.open ? `<button class="btn small" data-payall="${esc(r.patientId)}">${icon('check', 15)} Quitar</button>` : ''}
                <button class="btn small wa" data-bill="${esc(r.patientId)}" aria-label="Enviar resumo de ${esc(p.name)} pelo WhatsApp">${icon('wa', 15)}</button>
              </td></tr>`;
          }).join('')}</tbody>
          <tfoot><tr><td>Total</td><td class="num">${f.items.length}</td><td class="num">${money(f.billed)}</td><td class="num">${money(f.open)}</td><td></td></tr></tfoot>
        </table></div>` : `<p class="empty-line">Nenhuma sessão realizada neste mês ainda.</p>`}
      </section>

      <section class="card">
        <div class="card-head"><h2>Extrato</h2><span class="muted">${f.items.length} lançamento${f.items.length === 1 ? '' : 's'}</span></div>
        ${f.items.length ? `<ul class="rows compact">${f.items.map(o => `
          <li class="row" data-occ="${esc(o.id)}">
            <button class="row-main" data-open><span class="row-time"><small>${D.WD[D.wdOf(o.date)]}</small>${D.dm(o.date)}</span>
            <span class="row-text"><b>${esc(D.patientName(o.patientId))}</b><small>${o.status === 'missed' ? 'Falta cobrada' : o.seriesId ? 'Horário fixo' : 'Avulso'}</small></span></button>
            <span class="row-val">${money(o.value)}</span>
            <button class="toggle small${o.paid ? ' on' : ''}" data-pay="${esc(o.id)}">${o.paid ? 'Pago' : 'Em aberto'}</button>
          </li>`).join('')}</ul>` : `<p class="empty-line">Sem lançamentos.</p>`}
      </section>
    </div>`;

  view.firstElementChild.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.nav) {
      const n = Number(b.dataset.nav);
      state.month = n === 0 ? D.monthStart(t) : D.addMonths(state.month, n);
      return financeiro(view);
    }
    if (b.dataset.pay) {
      const o = f.items.find(x => x.id === b.dataset.pay);
      if (o) D.saveAppt(o, { paid: !o.paid, paidAt: o.paid ? null : t });
    } else if (b.dataset.payall) {
      const list = f.items.filter(o => o.patientId === b.dataset.payall && !o.paid);
      list.forEach((o, i) => D.saveAppt(o, { paid: true, paidAt: t }, { silent: i < list.length - 1 }));
      toast('Sessões do mês marcadas como pagas.');
    } else if (b.dataset.bill) {
      const p = store.get(b.dataset.bill) || {};
      sendDialog({ title: 'Resumo do mês', text: WA.billingMessage(b.dataset.bill, from), phone: p.phone, phoneLabel: 'WhatsApp do responsável' });
    } else if ('open' in b.dataset) {
      const o = f.items.find(x => x.id === b.closest('[data-occ]')?.dataset.occ);
      if (o) apptDialog(o);
    } else if ('csv' in b.dataset) {
      const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const lines = [['Data', 'Paciente', 'Tipo', 'Situação', 'Valor', 'Pago', 'Pago em'].map(q).join(';')];
      f.items.forEach(o => lines.push([D.dmy(o.date), D.patientName(o.patientId), o.seriesId ? 'Fixo' : 'Avulso', D.STATUS_LABEL[o.status],
        (Number(o.value) || 0).toFixed(2).replace('.', ','), o.paid ? 'Sim' : 'Não', D.dmy(o.paidAt || '')].map(q).join(';')));
      download(`financeiro-${from.slice(0, 7)}.csv`, '﻿' + lines.join('\r\n'), 'text/csv;charset=utf-8');
    }
  });
}
