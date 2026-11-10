/**
 * Planejamento terapêutico — sintomas → motor de estratégias (PBE) → plano e relatórios.
 * Integra o antigo "Planejamento Terapêutico" à ficha do paciente:
 * cada plano fica salvo no histórico do paciente.
 *
 * plan: { id, type:'plan', patientId, date, sessoesSemana, cid, obs,
 *         sintomas: { [modId]: [sintomaId] }, estrategias: [estId],
 *         modulos: [modId], edits: { [modId]: { cp, lp, freq, micro } } }
 */
import * as store from '../store.js';
import * as D from '../domain.js';
import { $, $$, esc, icon, toast, confirmDialog, printHtml } from '../ui.js';
import { AREA as FALA } from '../../data/area-1-fala.js';
import { AREA as ESCRITA } from '../../data/area-2-escrita.js';
import { AREA as MECANICA } from '../../data/area-3-mecanica.js';
import { AREA as SINDROMES } from '../../data/area-4-sindromes.js';
import { OBJECTIVOS } from '../../data/objetivos.js';

const AREAS = [FALA, ESCRITA, MECANICA, SINDROMES];
const MODS = new Map(AREAS.flatMap(a => a.modules.map(m => [m.id, m])));
const ui = { area: AREAS[0].id, q: '', open: new Set(), planId: null };

/* ── Estratégia: "A - Nome:Descrição" → { name, desc } ── */
function strat(e) {
  const text = String(e.label || ''), i = text.indexOf(':');
  return {
    name: (i > -1 ? text.slice(0, i) : text).replace(/^[A-Z]\s*[-–]\s*/, '').trim(),
    desc: i > -1 ? text.slice(i + 1).trim() : '',
  };
}
const letterIdx = l => l.charCodeAt(0) - 65;

function fieldOf(plan, mod, key, weekly) {
  const saved = plan.edits?.[mod.id]?.[key];
  if (saved !== undefined) return saved;
  const o = OBJECTIVOS[mod.id] || {};
  if (key === 'freq') return o.freq || mod.freq || (weekly ? `${weekly}x / semana` : '');
  return o[key] || mod[key] || '';
}
const selectedMods = plan => AREAS.flatMap(a => a.modules).filter(m =>
  (plan.sintomas?.[m.id] || []).length || m.estrategias.some(e => plan.estrategias.includes(e.id)));
const stratsOf = (plan, mod) => {
  const sel = mod.estrategias.filter(e => plan.estrategias.includes(e.id));
  return sel.length ? sel : mod.estrategias;
};

export default function plano(view, patientId, planId = 'novo') {
  const p = store.get(patientId);
  if (!p) { view.innerHTML = `<div class="page"><div class="empty"><h2>Paciente não encontrado</h2><a class="btn" href="#/pacientes">Ver pacientes</a></div></div>`; return; }
  const s = store.settings();
  let plan = planId !== 'novo' ? store.get(planId) : null;
  let isNew = !plan;
  if (!plan) {
    plan = { id: store.uid(), type: 'plan', patientId, date: D.today(), cid: p.cid || '', obs: '',
      sessoesSemana: String(D.activeSeriesOf(patientId).filter(x => x.interval !== 2).length || ''),
      sintomas: {}, estrategias: [], modulos: [], edits: {} };
  } else plan = JSON.parse(JSON.stringify(plan));
  plan.sintomas ||= {}; plan.estrategias ||= []; plan.edits ||= {};
  if (ui.planId !== plan.id) { ui.planId = plan.id; ui.open = new Set(selectedMods(plan).map(m => m.id)); ui.q = ''; }

  let timer;
  const save = (now = false) => {
    clearTimeout(timer);
    const run = () => {
      timer = null;
      plan.modulos = selectedMods(plan).map(m => m.id);
      plan = store.put(plan, { silent: true });
      if (isNew) { isNew = false; ui.planId = plan.id; history.replaceState(null, '', `#/plano/${patientId}/${plan.id}`); }
      const el = $('#plan-saved', view); if (el) { el.textContent = 'Salvo'; el.classList.add('on'); setTimeout(() => el.classList.remove('on'), 1500); }
    };
    now ? run() : (timer = setTimeout(run, 500));
  };

  /* ── Passo 1: módulos, sintomas e estratégias ─────── */
  function drawPicker() {
    const q = ui.q.trim().toLowerCase();
    const match = m => !q || [m.label, m.desc, m.tag, ...m.sintomas.map(x => x.label), ...m.estrategias.map(x => x.label)].some(t => t.toLowerCase().includes(q));
    const areas = q ? AREAS : AREAS.filter(a => a.id === ui.area);
    const mods = areas.flatMap(a => a.modules).filter(match);

    $('#plan-tabs', view).innerHTML = AREAS.map(a => {
      const n = a.modules.filter(m => selectedMods(plan).includes(m)).length;
      return `<button class="${!q && a.id === ui.area ? 'on' : ''}" data-area="${a.id}">${esc(a.label)}${n ? `<em>${n}</em>` : ''}</button>`;
    }).join('');

    $('#plan-mods', view).innerHTML = mods.length ? mods.map(m => {
      const sint = plan.sintomas[m.id] || [];
      const nEst = m.estrategias.filter(e => plan.estrategias.includes(e.id)).length;
      const open = ui.open.has(m.id);
      const reverse = {};
      Object.entries(m.motor || {}).forEach(([sid, letters]) => letters.forEach(l => (reverse[l] ||= []).push(m.sintomas.find(x => x.id === sid)?.label)));
      return `
        <article class="mod${open ? ' open' : ''}${sint.length || nEst ? ' sel' : ''}">
          <button class="mod-head" data-mod="${m.id}" aria-expanded="${open}">
            <span class="grow"><b>${esc(m.label)}</b><small>${esc(m.desc)}</small></span>
            ${sint.length || nEst ? `<span class="chip st-done">${sint.length} sintoma${sint.length === 1 ? '' : 's'} · ${nEst} estratégia${nEst === 1 ? '' : 's'}</span>` : `<span class="chip">${esc(m.tag)}</span>`}
            ${icon('down')}
          </button>
          ${open ? `<div class="mod-body">
            <h4>Sintomas observados</h4>
            <div class="checks">${m.sintomas.map(x => `
              <label class="ck"><input type="checkbox" data-sint="${m.id}|${x.id}"${sint.includes(x.id) ? ' checked' : ''}><span>${esc(x.label)}</span></label>`).join('')}</div>
            <h4>Estratégias sugeridas <small>marcadas automaticamente pelos sintomas — ajuste à vontade</small></h4>
            <div class="checks strat">${m.estrategias.map((e, i) => {
              const st = strat(e), trig = (reverse[String.fromCharCode(65 + i)] || []).filter(Boolean);
              return `<label class="ck"><input type="checkbox" data-est="${e.id}"${plan.estrategias.includes(e.id) ? ' checked' : ''}>
                <span><b>${esc(st.name)}</b>${st.desc ? `<small>${esc(st.desc)}</small>` : ''}${trig.length ? `<i>Indicada para: ${esc(trig.map(t => t.length > 55 ? t.slice(0, 55) + '…' : t).join('; '))}</i>` : ''}</span></label>`;
            }).join('')}</div>
          </div>` : ''}
        </article>`;
    }).join('') : `<p class="empty-line">Nada encontrado para “${esc(ui.q)}”.</p>`;
  }

  /* ── Passo 2: plano editável ─────────────────────── */
  function drawPlan() {
    const sel = selectedMods(plan);
    $('#plan-out', view).innerHTML = sel.length ? `
      ${sel.map(m => {
        const sint = m.sintomas.filter(x => (plan.sintomas[m.id] || []).includes(x.id));
        const f = k => esc(fieldOf(plan, m, k, plan.sessoesSemana));
        return `
          <article class="plan-area" data-area-id="${m.id}">
            <header><h3>${esc(m.label)}</h3><span class="chip">${esc(m.tag)}</span></header>
            <div class="plan-grid">
              <div><h4>Sintomas observados</h4>${sint.length ? `<ul class="bul">${sint.map(x => `<li>${esc(x.label)}</li>`).join('')}</ul>` : '<p class="muted">Nenhum marcado.</p>'}</div>
              <div><h4>Estratégias</h4><ul class="bul">${stratsOf(plan, m).map(e => `<li>${esc(strat(e).name)}</li>`).join('')}</ul></div>
            </div>
            <div class="grid2">
              <label class="field"><span>Objetivo — curto prazo</span><textarea rows="3" data-edit="${m.id}|cp">${f('cp')}</textarea></label>
              <label class="field"><span>Objetivo — longo prazo</span><textarea rows="3" data-edit="${m.id}|lp">${f('lp')}</textarea></label>
              <label class="field"><span>Frequência</span><input data-edit="${m.id}|freq" value="${f('freq')}"></label>
              <label class="field"><span>Prática domiciliar</span><input data-edit="${m.id}|micro" value="${f('micro')}"></label>
            </div>
          </article>`;
      }).join('')}
      <label class="field"><span>Observações</span><textarea rows="3" id="plan-obs" placeholder="Comportamento, engajamento, resposta às atividades, orientações ao responsável…">${esc(plan.obs)}</textarea></label>
      <div class="plan-actions">
        <button class="btn primary" data-print="interno">${icon('print')} Imprimir acompanhamento</button>
        <button class="btn" data-print="prof">${icon('note')} Relatório para família / escola</button>
      </div>`
      : `<p class="empty-line">Marque os sintomas acima: o plano aparece aqui, com objetivos e estratégias já preenchidos.</p>`;
    const n = sel.length;
    $('#plan-count', view).textContent = n ? `${n} área${n > 1 ? 's' : ''}` : '';
  }

  view.innerHTML = `
    <div class="page page-plan">
      <a class="back" href="#/paciente/${esc(patientId)}/planos">${icon('left', 16)} ${esc(p.name)}</a>
      <header class="page-head">
        <div><p class="eyebrow">Planejamento terapêutico · PBE</p><h1>${esc(p.name)}</h1>
          <p class="muted">${[D.ageOf(p.birth), p.guardian && 'Resp.: ' + p.guardian].filter(Boolean).map(esc).join(' · ')}</p></div>
        <div class="toolbar"><span class="saved" id="plan-saved">Salvo</span>
          ${planId !== 'novo' ? `<button class="btn small ghost danger-text" data-del>${icon('trash', 16)} Excluir plano</button>` : ''}</div>
      </header>

      <section class="card">
        <div class="grid3">
          <label class="field"><span>Data</span><input type="date" id="plan-date" value="${esc(plan.date)}"></label>
          <label class="field"><span>Sessões / semana</span><input type="number" min="0" id="plan-sem" value="${esc(plan.sessoesSemana)}"></label>
          <label class="field"><span>CID / hipótese diagnóstica</span><input id="plan-cid" value="${esc(plan.cid)}" placeholder="Ex.: F80.0 – Desvio fonológico"></label>
        </div>
      </section>

      <section class="card">
        <div class="card-head"><h2><span class="step">1</span> Sintomas clínicos observáveis</h2></div>
        <label class="search">${icon('search')}<input type="search" id="plan-q" placeholder="Buscar sintoma, condição ou estratégia…" value="${esc(ui.q)}" aria-label="Buscar"></label>
        <div class="pilltabs" id="plan-tabs"></div>
        <div class="mods" id="plan-mods"></div>
      </section>

      <section class="card">
        <div class="card-head"><h2><span class="step">2</span> Plano terapêutico</h2><span class="muted" id="plan-count"></span></div>
        <div id="plan-out"></div>
      </section>
    </div>`;

  drawPicker(); drawPlan();
  const root = view.firstElementChild;

  root.addEventListener('click', async e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.area) { ui.area = b.dataset.area; ui.q = ''; $('#plan-q', view).value = ''; drawPicker(); }
    else if (b.dataset.mod) { ui.open.has(b.dataset.mod) ? ui.open.delete(b.dataset.mod) : ui.open.add(b.dataset.mod); drawPicker(); }
    else if (b.dataset.print) { save(true); printHtml(b.dataset.print === 'prof' ? docProfissional(plan, p, s) : docInterno(plan, p, s)); }
    else if ('del' in b.dataset) {
      if (!await confirmDialog('Excluir este plano terapêutico?', { ok: 'Excluir', danger: true })) return;
      clearTimeout(timer); timer = null; store.remove(plan.id); toast('Plano excluído.'); location.hash = `#/paciente/${patientId}/planos`;
    }
  });

  root.addEventListener('change', e => {
    const el = e.target;
    if (el.dataset.sint) {
      const [mid, sid] = el.dataset.sint.split('|'), m = MODS.get(mid);
      const cur = new Set(plan.sintomas[mid] || []);
      el.checked ? cur.add(sid) : cur.delete(sid);
      plan.sintomas[mid] = [...cur];
      const est = new Set(plan.estrategias);
      (m.motor?.[sid] || []).forEach(l => {
        const e2 = m.estrategias[letterIdx(l)];
        if (!e2) return;
        if (el.checked) est.add(e2.id);
        else if (![...cur].some(o => (m.motor[o] || []).includes(l))) est.delete(e2.id); // só remove se nenhum outro sintoma precisa
      });
      plan.estrategias = [...est];
      save(true); drawPicker(); drawPlan();
    } else if (el.dataset.est) {
      const est = new Set(plan.estrategias);
      el.checked ? est.add(el.dataset.est) : est.delete(el.dataset.est);
      plan.estrategias = [...est];
      save(true); drawPicker(); drawPlan();
    }
  });

  root.addEventListener('input', e => {
    const el = e.target;
    if (el.id === 'plan-q') { ui.q = el.value; drawPicker(); return; }
    if (el.id === 'plan-date') plan.date = el.value;
    else if (el.id === 'plan-sem') plan.sessoesSemana = el.value;
    else if (el.id === 'plan-cid') plan.cid = el.value;
    else if (el.id === 'plan-obs') plan.obs = el.value;
    else if (el.dataset.edit) { const [mid, k] = el.dataset.edit.split('|'); (plan.edits[mid] ||= {})[k] = el.value; }
    else return;
    if (isNew && !selectedMods(plan).length) return; // não grava plano vazio
    save();
  });

  return () => { if (timer) { clearTimeout(timer); if (!isNew || selectedMods(plan).length) { plan.modulos = selectedMods(plan).map(m => m.id); store.put(plan, { silent: true }); } } };
}

/* ══ Documentos para impressão ════════════════════════ */
const docHead = (title, sub, s) => `
  <header class="doc-head">
    <div><div class="doc-title">${esc(title)}</div><div class="doc-sub">${esc(sub)}</div></div>
    <div class="doc-fono"><b>${esc(s.name || 'Fonoaudióloga responsável')}</b>${s.crfa ? `<span>CRFa ${esc(s.crfa)}</span>` : ''}</div>
  </header>`;
const docPatient = (plan, p) => `
  <div class="doc-strip">
    ${[['Paciente', p.name], ['Idade', D.ageOf(p.birth)], ['Data', D.dmy(plan.date)], ['Responsável', p.guardian], ['CID', plan.cid], ['Sessões/semana', plan.sessoesSemana]]
      .filter(([, v]) => v).map(([l, v]) => `<span><small>${l}</small>${esc(v)}</span>`).join('')}
  </div>`;
const docSign = (plan, p, s, withGuardian) => `
  <div class="doc-sign">
    <div><i></i><b>${esc(s.name || '')}</b><span>Fonoaudióloga${s.crfa ? ' · CRFa ' + esc(s.crfa) : ''}</span></div>
    ${withGuardian ? `<div><i></i><b>${esc(p.guardian || '')}</b><span>Responsável</span></div>` : ''}
    <div class="doc-date">${D.dmy(plan.date)}</div>
  </div>`;

function docInterno(plan, p, s) {
  return `<article class="doc">
    ${docHead('Plano Terapêutico Fonoaudiológico', 'Acompanhamento · Prática Baseada em Evidências', s)}
    ${docPatient(plan, p)}
    ${selectedMods(plan).map(m => {
      const sint = m.sintomas.filter(x => (plan.sintomas[m.id] || []).includes(x.id));
      const f = k => esc(fieldOf(plan, m, k, plan.sessoesSemana));
      return `<section class="doc-area">
        <h2>${esc(m.label)} <small>${esc(m.tag)}</small></h2>
        <table class="doc-table">
          <tr><th>Sintomas observados</th><td>${sint.length ? `<ul>${sint.map(x => `<li>${esc(x.label)}</li>`).join('')}</ul>` : '—'}</td></tr>
          <tr><th>Objetivo — curto prazo</th><td>${f('cp')}</td></tr>
          <tr><th>Objetivo — longo prazo</th><td>${f('lp')}</td></tr>
          <tr><th>Estratégias</th><td>${stratsOf(plan, m).map(e => { const st = strat(e); return `<p><b>${esc(st.name)}</b>${st.desc ? ' — ' + esc(st.desc) : ''}</p>`; }).join('')}</td></tr>
          <tr><th>Frequência</th><td>${f('freq')}</td></tr>
          <tr><th>Prática domiciliar</th><td>${f('micro')}</td></tr>
        </table></section>`;
    }).join('')}
    ${plan.obs ? `<section class="doc-area"><h2>Observações</h2><p>${esc(plan.obs)}</p></section>` : ''}
    ${docSign(plan, p, s, true)}
  </article>`;
}

function docProfissional(plan, p, s) {
  const sel = selectedMods(plan);
  return `<article class="doc">
    ${docHead('Relatório Terapêutico Fonoaudiológico', 'Planejamento e objetivos terapêuticos · PBE', s)}
    ${docPatient(plan, { ...p, guardian: '' })}
    <p class="doc-p">Este relatório descreve o planejamento terapêutico fonoaudiológico de ${esc(p.name)}, elaborado com base em avaliação clínica e sustentado em práticas baseadas em evidências (PBE). ${sel.length > 1 ? `São contempladas ${sel.length} áreas` : 'É contemplada 1 área'} de intervenção, com objetivos terapêuticos definidos e abordagens específicas para cada condição identificada. Este documento pode ser compartilhado com familiares, educadores e demais profissionais envolvidos no cuidado.</p>
    ${sel.map(m => {
      const f = k => esc(fieldOf(plan, m, k, plan.sessoesSemana));
      const ctx = (OBJECTIVOS[m.id] || {}).contexto || m.desc || '';
      return `<section class="doc-area">
        <h2>${esc(m.label)} <small>${esc(m.tag)}</small></h2>
        ${ctx ? `<p class="doc-p">${esc(ctx)}</p>` : ''}
        ${f('cp') ? `<p><b>Objetivo imediato:</b> ${f('cp')}</p>` : ''}
        ${f('lp') ? `<p><b>Objetivo ampliado:</b> ${f('lp')}</p>` : ''}
        <p><b>Abordagens terapêuticas:</b></p><ul>${stratsOf(plan, m).map(e => `<li>${esc(strat(e).name)}</li>`).join('')}</ul>
        ${f('freq') ? `<p><b>Frequência recomendada:</b> ${f('freq')}.</p>` : ''}
        ${f('micro') ? `<p><b>Prática domiciliar:</b> ${f('micro')}.</p>` : ''}
      </section>`;
    }).join('')}
    <p class="doc-p">Recomenda-se a manutenção da regularidade nas sessões terapêuticas e o envolvimento ativo da família nas orientações fornecidas pela profissional. Este planejamento é dinâmico e poderá ser revisado conforme a evolução clínica. Para esclarecimentos adicionais, entrar em contato com a fonoaudióloga responsável.</p>
    ${docSign(plan, p, s, false)}
  </article>`;
}
