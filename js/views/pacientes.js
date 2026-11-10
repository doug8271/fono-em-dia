/**
 * Pacientes — lista com busca, horários fixos e arquivados ("anteriores").
 */
import * as D from '../domain.js';
import { $, esc, icon, avatar } from '../ui.js';
import { patientDialog } from '../dialogs.js';

const state = { q: '', archived: false };

export default function pacientes(view) {
  const draw = () => {
    const q = state.q.trim().toLowerCase();
    const list = D.patients({ archived: state.archived }).filter(p => !q || p.name.toLowerCase().includes(q) || (p.guardian || '').toLowerCase().includes(q));
    $('#pt-list', view).innerHTML = list.length ? list.map(p => {
      const ser = D.activeSeriesOf(p.id).sort((a, b) => a.weekday - b.weekday);
      return `
        <a class="pcard" href="#/paciente/${p.id}">
          ${avatar(p, 64)}
          <span class="pcard-text">
            <b>${esc(p.name)}</b>
            <small>${[D.ageOf(p.birth), p.cid].filter(Boolean).map(esc).join(' · ') || '&nbsp;'}</small>
            <span class="chips">${ser.length
              ? ser.map(s => `<span class="chip">${icon('repeat', 12)} ${D.WD[s.weekday]} ${esc(s.time)}</span>`).join('')
              : `<span class="chip muted">${state.archived ? 'Arquivado' : 'Sem horário fixo'}</span>`}</span>
          </span>
        </a>`;
    }).join('') : `<div class="empty"><h2>${q ? 'Ninguém encontrado' : state.archived ? 'Nenhum paciente anterior' : 'Nenhum paciente ainda'}</h2>
        <p>${q ? 'Tente outro nome.' : state.archived ? 'Pacientes que receberam alta ou pausaram aparecem aqui.' : 'Cadastre o primeiro paciente para montar a agenda.'}</p></div>`;
  };

  view.innerHTML = `
    <div class="page">
      <header class="page-head">
        <div><p class="eyebrow">Pacientes</p><h1>${state.archived ? 'Anteriores' : 'Em atendimento'}</h1></div>
        <div class="toolbar">
          <div class="seg small">
            <label><input type="radio" name="arch" value="0"${!state.archived ? ' checked' : ''}><span>Ativos (${D.patients().length})</span></label>
            <label><input type="radio" name="arch" value="1"${state.archived ? ' checked' : ''}><span>Anteriores (${D.patients({ archived: true }).length})</span></label>
          </div>
          <button class="btn primary" data-add>${icon('plus')} Novo paciente</button>
        </div>
      </header>
      <label class="search">${icon('search')}<input type="search" id="pt-q" placeholder="Buscar por nome ou responsável…" value="${esc(state.q)}" aria-label="Buscar paciente"></label>
      <div class="pgrid" id="pt-list"></div>
    </div>`;
  draw();
  $('#pt-q', view).addEventListener('input', e => { state.q = e.target.value; draw(); });
  $('[data-add]', view).addEventListener('click', () => patientDialog(null, p => { location.hash = `#/paciente/${p.id}`; }));
  view.firstElementChild.addEventListener('change', e => {
    if (e.target.name === 'arch') { state.archived = e.target.value === '1'; pacientes(view); }
  });
}
