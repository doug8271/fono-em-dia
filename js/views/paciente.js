/**
 * Ficha do paciente — dados, horários fixos, evolução, planos e financeiro.
 */
import * as store from '../store.js';
import * as D from '../domain.js';
import * as WA from '../whatsapp.js';
import { $, esc, icon, avatar, money, toast, confirmDialog, pickPhoto } from '../ui.js';
import { patientDialog, newApptDialog, apptDialog, seriesDialog, pastSessionDialog, sendDialog } from '../dialogs.js';
import { apptRow, bindRows } from './hoje.js';

const tabs = [['resumo', 'Resumo'], ['evolucao', 'Evolução'], ['planos', 'Planos'], ['financeiro', 'Financeiro']];

export default function paciente(view, id, tab = 'resumo') {
  const p = store.get(id);
  if (!p || p.type !== 'patient') {
    view.innerHTML = `<div class="page"><div class="empty"><h2>Paciente não encontrado</h2><a class="btn" href="#/pacientes">Ver pacientes</a></div></div>`;
    return;
  }
  const t = D.today();
  const series = D.activeSeriesOf(id).sort((a, b) => a.weekday - b.weekday || a.time.localeCompare(b.time));
  const upcoming = D.occurrences(t, D.addDays(t, 35), { patientId: id }).filter(o => o.status === 'scheduled').slice(0, 5);
  const history = D.occurrences('2000-01-01', t, { patientId: id }).filter(o => o.status !== 'scheduled' || o.date < t).reverse();
  const plans = store.all('plan').filter(x => x.patientId === id).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const fin = D.finance('2000-01-01', t, id);
  let rows = [];
  let body = '';

  if (tab === 'resumo') {
    rows = upcoming;
    body = `
      <div class="cols">
        <section class="card">
          <div class="card-head"><h2>Horários fixos</h2><button class="btn small" data-add-fixed>${icon('plus', 16)} Adicionar</button></div>
          ${series.length ? `<ul class="rows compact">${series.map(s => `
            <li class="row"><span class="row-time">${D.WD[s.weekday]}<small>${esc(s.time)}</small></span>
              <span class="row-text"><b>${esc(D.seriesLabel(s))}</b><small>${s.duration} min · ${money(s.value)} · desde ${D.dmy(s.startDate)}</small></span>
              <button class="icon-btn" data-series="${s.id}" aria-label="Editar horário fixo">${icon('edit')}</button></li>`).join('')}</ul>`
            : `<p class="empty-line">Sem horário fixo. Adicione um para ele aparecer toda semana na agenda.</p>`}
          <div class="card-head" style="margin-top:22px"><h2>Próximos atendimentos</h2><button class="btn small ghost" data-add-single>${icon('plus', 16)} Avulso</button></div>
          ${upcoming.length ? `<ul class="rows">${upcoming.map(o => apptRow(o, { showDate: true })).join('')}</ul>` : `<p class="empty-line">Nada agendado.</p>`}
        </section>
        <section class="card">
          <div class="card-head"><h2>Cadastro</h2><button class="btn small ghost" data-edit>${icon('edit', 16)} Editar</button></div>
          <dl class="facts">
            <div><dt>Idade</dt><dd>${esc(D.ageOf(p.birth)) || '—'}${p.birth ? ` <small>(${D.dmy(p.birth)})</small>` : ''}</dd></div>
            <div><dt>Responsável</dt><dd>${esc(p.guardian) || '—'}</dd></div>
            <div><dt>WhatsApp</dt><dd>${p.phone ? `<a class="link" target="_blank" rel="noopener" href="https://wa.me/${WA.normalizePhone(p.phone)}">${esc(p.phone)}</a>` : '—'}</dd></div>
            <div><dt>CID / hipótese</dt><dd>${esc(p.cid) || '—'}</dd></div>
            <div><dt>Valor da sessão</dt><dd>${p.defaultValue ? money(p.defaultValue) : '—'}</dd></div>
            <div><dt>Sessões realizadas</dt><dd>${fin.done}</dd></div>
          </dl>
          ${p.notes ? `<p class="note-box">${esc(p.notes)}</p>` : ''}
          <button class="btn ghost block" data-archive>${p.archived ? 'Reativar paciente' : 'Mover para anteriores (alta / pausa)'}</button>
        </section>
      </div>`;
  }

  if (tab === 'evolucao') {
    rows = history;
    body = `
      <section class="card">
        <div class="card-head"><h2>Evolução <span class="count">${history.filter(o => o.status === 'done').length}</span></h2>
          <button class="btn small primary" data-past>${icon('plus', 16)} Registrar sessão</button></div>
        ${history.length ? `<ol class="timeline">${history.map(o => {
          const st = D.isPending(o) ? 'pending' : o.status;
          return `<li class="tl st-${st}" data-occ="${esc(o.id)}">
            <button class="tl-main" data-open>
              <span class="tl-date"><b>${D.dmy(o.date)}</b><small>${D.WD[D.wdOf(o.date)]}${o.time ? ' · ' + esc(o.time) : ''}</small></span>
              <span class="chip st-${st}">${st === 'pending' ? 'A confirmar' : D.STATUS_LABEL[o.status]}</span>
              <span class="tl-val">${money(o.value)}${o.paid ? ' <i class="dot ok" title="Pago"></i>' : ''}</span>
            </button>
            ${o.notes ? `<p class="tl-notes">${esc(o.notes)}</p>` : st === 'done' ? `<p class="tl-notes empty">Sem evolução registrada — toque para escrever.</p>` : ''}
          </li>`;
        }).join('')}</ol>` : `<p class="empty-line">Nenhuma sessão registrada ainda.</p>`}
      </section>`;
  }

  if (tab === 'planos') {
    body = `
      <section class="card">
        <div class="card-head"><h2>Planejamento terapêutico</h2><a class="btn small primary" href="#/plano/${id}/novo">${icon('plus', 16)} Novo plano</a></div>
        ${plans.length ? `<ul class="rows">${plans.map(pl => `
          <li class="row"><a class="row-main" href="#/plano/${id}/${pl.id}">
            <span class="row-time"><small>${D.dmy(pl.date)}</small></span>
            <span class="row-text"><b>${(pl.modulos || []).length} área${(pl.modulos || []).length === 1 ? '' : 's'} de intervenção</b>
              <small>${(pl.estrategias || []).length} estratégias selecionadas${pl.cid ? ' · ' + esc(pl.cid) : ''}</small></span>
            ${icon('right')}</a></li>`).join('')}</ul>`
          : `<p class="empty-line">Monte o plano a partir dos sintomas observados: o app sugere as estratégias baseadas em evidências e gera os relatórios.</p>`}
      </section>`;
  }

  if (tab === 'financeiro') {
    const months = new Map();
    fin.items.forEach(o => { const k = o.date.slice(0, 7); if (!months.has(k)) months.set(k, []); months.get(k).push(o); });
    const keys = [...months.keys()].sort().reverse();
    rows = fin.items;
    body = `
      <section class="card">
        <dl class="kpis">
          <div><dt>Total realizado</dt><dd>${money(fin.billed)}</dd></div>
          <div><dt>Recebido</dt><dd class="ok">${money(fin.received)}</dd></div>
          <div><dt>Em aberto</dt><dd class="${fin.open ? 'warn' : ''}">${money(fin.open)}</dd></div>
        </dl>
        ${keys.length ? keys.map(k => {
          const list = months.get(k), open = list.filter(o => !o.paid);
          return `<div class="month-block">
            <div class="card-head"><h3>${esc(D.monthLabel(k + '-01'))}</h3>
              <span class="btn-row">
                ${open.length ? `<button class="btn small" data-payall="${k}">${icon('check', 16)} Quitar mês</button>` : '<span class="chip st-done">Quitado</span>'}
                <button class="btn small wa" data-bill="${k}">${icon('wa', 16)} Enviar resumo</button>
              </span></div>
            <ul class="rows compact">${list.map(o => `<li class="row" data-occ="${esc(o.id)}">
              <button class="row-main" data-open><span class="row-time"><small>${D.dm(o.date)}</small></span>
              <span class="row-text"><b>${o.status === 'missed' ? 'Falta cobrada' : 'Sessão'}</b></span></button>
              <span class="row-val">${money(o.value)}</span>
              <button class="toggle small${o.paid ? ' on' : ''}" data-pay="${esc(o.id)}">${o.paid ? 'Pago' : 'Em aberto'}</button></li>`).join('')}</ul></div>`;
        }).join('') : `<p class="empty-line">Sem sessões realizadas.</p>`}
      </section>`;
  }

  view.innerHTML = `
    <div class="page">
      <a class="back" href="#/pacientes">${icon('left', 16)} Pacientes</a>
      <header class="phead">
        <button class="photo-pick" data-photo aria-label="${p.photo ? 'Trocar a foto' : 'Colocar uma foto'} de ${esc(p.name)}" title="${p.photo ? 'Trocar foto' : 'Colocar foto'}">
          ${avatar(p, 88)}<i>${icon('camera', 16)}</i>
        </button>
        <div class="grow">
          <h1>${esc(p.name)}${p.archived ? ' <span class="chip muted">Anterior</span>' : ''}</h1>
          <p class="muted">${[D.ageOf(p.birth), p.cid, series.map(s => `${D.WD[s.weekday]} ${s.time}`).join(', ')].filter(Boolean).map(esc).join(' · ') || 'Cadastro básico'}</p>
        </div>
        <a class="btn" href="#/plano/${id}/novo">${icon('clip')} Novo plano</a>
      </header>
      <nav class="tabs" aria-label="Seções do paciente">
        ${tabs.map(([k, l]) => `<a href="#/paciente/${id}/${k}" class="${k === tab ? 'on' : ''}"${k === tab ? ' aria-current="page"' : ''}>${l}</a>`).join('')}
      </nav>
      ${body}
    </div>`;

  const root = view.firstElementChild;
  bindRows(root, rows);
  root.addEventListener('click', async e => {
    const b = e.target.closest('button');
    if (!b) return;
    if ('photo' in b.dataset) {
      try {
        const photo = await pickPhoto();
        if (photo) { store.put({ ...p, photo }); toast('Foto atualizada.'); }
      } catch (err) { toast(err.message, 'bad'); }
    }
    else if ('edit' in b.dataset) patientDialog(p);
    else if ('addFixed' in b.dataset) newApptDialog({ patientId: id, kind: 'fixed' });
    else if ('addSingle' in b.dataset) newApptDialog({ patientId: id, kind: 'single' });
    else if ('past' in b.dataset) pastSessionDialog(id);
    else if (b.dataset.series) seriesDialog(store.get(b.dataset.series));
    else if (b.dataset.pay) {
      const o = fin.items.find(x => x.id === b.dataset.pay);
      if (o) D.saveAppt(o, { paid: !o.paid, paidAt: o.paid ? null : t });
    }
    else if (b.dataset.payall) {
      const list = fin.items.filter(o => o.date.startsWith(b.dataset.payall) && !o.paid);
      list.forEach((o, i) => D.saveAppt(o, { paid: true, paidAt: t }, { silent: i < list.length - 1 }));
      toast('Mês quitado.');
    }
    else if (b.dataset.bill) {
      sendDialog({ title: 'Resumo do mês', text: WA.billingMessage(id, b.dataset.bill + '-01'), phone: p.phone, phoneLabel: 'WhatsApp do responsável' });
    }
    else if ('archive' in b.dataset) {
      if (!p.archived) {
        if (!await confirmDialog(`Mover ${p.name} para anteriores? Os horários fixos serão encerrados; todo o histórico fica guardado.`, { ok: 'Mover' })) return;
        D.seriesOf(id).filter(s => !s.endDate || s.endDate >= t).forEach(s => D.endSeries(s));
      }
      store.put({ ...p, archived: !p.archived });
      toast(p.archived ? 'Paciente reativado.' : 'Movido para anteriores.');
    }
  });
}
