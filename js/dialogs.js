/**
 * dialogs.js — diálogos compartilhados: paciente, novo agendamento,
 * detalhe do atendimento e horário fixo.
 */
import * as store from './store.js';
import * as D from './domain.js';
import * as WA from './whatsapp.js';
import { $, $$, esc, icon, modal, toast, confirmDialog, avatar, money, pickPhoto } from './ui.js';

const val = (el, name) => $(`[name="${name}"]`, el)?.value.trim() ?? '';

/* ══ Paciente ═════════════════════════════════════════ */
export function patientDialog(patient = null, onSaved) {
  const p = patient || {};
  const s = store.settings();
  let photo = p.photo || '';
  modal({
    title: patient ? 'Editar paciente' : 'Novo paciente',
    body: `
      <form class="form" id="f-patient">
        <div class="photo-row">
          <button type="button" class="photo-pick" data-photo aria-label="Escolher foto">
            <span id="ph-prev">${avatar({ ...p, photo }, 88)}</span><i>${icon('camera', 16)}</i>
          </button>
          <span class="photo-actions">
            <button type="button" class="btn small" data-photo>${icon('camera', 16)} ${photo ? 'Trocar foto' : 'Tirar ou escolher foto'}</button>
            <button type="button" class="btn ghost small danger-text" data-photo-del${photo ? '' : ' hidden'}>Remover foto</button>
          </span>
        </div>
        <label class="field"><span>Nome completo *</span><input name="name" required value="${esc(p.name)}" autocomplete="off"></label>
        <div class="grid2">
          <label class="field"><span>Nascimento</span><input type="date" name="birth" value="${esc(p.birth)}"></label>
          <label class="field"><span>Valor da sessão (R$)</span><input type="number" step="0.01" min="0" name="defaultValue" value="${esc(p.defaultValue ?? s.defaultValue ?? '')}"></label>
        </div>
        <div class="grid2">
          <label class="field"><span>Responsável</span><input name="guardian" value="${esc(p.guardian)}" autocomplete="off"></label>
          <label class="field"><span>WhatsApp do responsável</span><input name="phone" inputmode="tel" placeholder="(11) 91234-5678" value="${esc(p.phone)}" autocomplete="off"></label>
        </div>
        <label class="field"><span>CID / hipótese diagnóstica</span><input name="cid" placeholder="Ex.: F80.0 – Desvio fonológico" value="${esc(p.cid)}" autocomplete="off"></label>
        <label class="field"><span>Observações</span><textarea name="notes" rows="3" placeholder="Escola, convênio, queixa principal…">${esc(p.notes)}</textarea></label>
      </form>`,
    footer: `<button class="btn ghost" data-close>Cancelar</button><button class="btn primary" form="f-patient">Salvar</button>`,
    onMount(el, close) {
      const drawPhoto = () => {
        $('#ph-prev', el).innerHTML = avatar({ ...p, name: val(el, 'name') || p.name, photo }, 88);
        $('[data-photo-del]', el).hidden = !photo;
        $('.photo-actions [data-photo]', el).lastChild.textContent = photo ? ' Trocar foto' : ' Tirar ou escolher foto';
      };
      el.addEventListener('click', async e => {
        if (e.target.closest('[data-photo]')) {
          try { const ph = await pickPhoto(); if (ph) { photo = ph; drawPhoto(); } }
          catch (err) { toast(err.message, 'bad'); }
        } else if (e.target.closest('[data-photo-del]')) { photo = ''; drawPhoto(); }
      });
      $('[name=name]', el).addEventListener('input', () => { if (!photo) drawPhoto(); });
      $('#f-patient', el).addEventListener('submit', e => {
        e.preventDefault();
        const name = val(el, 'name');
        if (!name) return;
        const saved = store.put({
          id: p.id || store.uid(), type: 'patient', archived: !!p.archived,
          color: p.color ?? store.all('patient').length,
          ...p, name, photo, birth: val(el, 'birth'), guardian: val(el, 'guardian'), phone: val(el, 'phone'),
          cid: val(el, 'cid'), notes: val(el, 'notes'), defaultValue: Number(val(el, 'defaultValue')) || 0,
        });
        close();
        toast(patient ? 'Paciente atualizado.' : 'Paciente cadastrado.');
        onSaved?.(saved);
      });
      if (!patient) $('[name=name]', el).focus();
    },
  });
}

/* ══ Novo agendamento (fixo ou avulso) ════════════════ */
export function newApptDialog({ date = D.today(), time = '', patientId = '', kind = 'fixed' } = {}) {
  const s = store.settings();
  const pats = D.patients();
  if (!pats.length) {
    toast('Cadastre um paciente primeiro.');
    return patientDialog(null, p => newApptDialog({ date, time, patientId: p.id, kind }));
  }
  const pre = store.get(patientId) || null;
  modal({
    title: 'Agendar atendimento',
    body: `
      <form class="form" id="f-appt">
        <label class="field"><span>Paciente *</span>
          <select name="patientId" required>
            <option value="">Selecione…</option>
            ${pats.map(p => `<option value="${p.id}"${p.id === patientId ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}
            <option value="__new">+ Cadastrar novo paciente</option>
          </select>
        </label>
        <div class="seg" role="radiogroup" aria-label="Tipo de agendamento">
          <label><input type="radio" name="kind" value="fixed"${kind === 'fixed' ? ' checked' : ''}><span>${icon('repeat', 16)} Horário fixo</span></label>
          <label><input type="radio" name="kind" value="single"${kind !== 'fixed' ? ' checked' : ''}><span>${icon('calendar', 16)} Avulso</span></label>
        </div>
        <div class="grid2">
          <label class="field"><span id="lbl-date">Data</span><input type="date" name="date" required value="${esc(date)}"></label>
          <label class="field"><span>Horário *</span><input type="time" name="time" required step="300" value="${esc(time)}"></label>
        </div>
        <div class="grid2">
          <label class="field"><span>Duração (min)</span><input type="number" name="duration" min="5" step="5" value="${esc(s.defaultDuration)}"></label>
          <label class="field"><span>Valor (R$)</span><input type="number" name="value" min="0" step="0.01" value="${esc(pre?.defaultValue || s.defaultValue || '')}"></label>
        </div>
        <label class="field" id="row-interval"><span>Repetição</span>
          <select name="interval"><option value="1">Toda semana</option><option value="2">A cada 15 dias</option></select>
        </label>
        <p class="hint" id="appt-hint"></p>
      </form>`,
    footer: `<button class="btn ghost" data-close>Cancelar</button><button class="btn primary" form="f-appt">Agendar</button>`,
    onMount(el, close) {
      const form = $('#f-appt', el);
      const refresh = () => {
        const fixed = form.kind.value === 'fixed';
        $('#row-interval', el).hidden = !fixed;
        $('#lbl-date', el).textContent = fixed ? 'A partir de' : 'Data';
        const d = form.date.value;
        $('#appt-hint', el).textContent = !d ? '' : fixed
          ? `${D.everyLabel(D.wdOf(d), Number(form.interval.value))}${form.time.value ? ' às ' + form.time.value : ''}, a partir de ${D.dmy(d)}. Fica na agenda até você encerrar.`
          : `Somente em ${D.WD_LONG[D.wdOf(d)]}, ${D.dmy(d)}.`;
      };
      form.addEventListener('input', refresh);
      form.patientId.addEventListener('change', () => {
        if (form.patientId.value === '__new') {
          close();
          return patientDialog(null, p => newApptDialog({ date: form.date.value, time: form.time.value, patientId: p.id, kind: form.kind.value }));
        }
        const p = store.get(form.patientId.value);
        if (p?.defaultValue) form.value.value = p.defaultValue;
      });
      refresh();
      form.addEventListener('submit', e => {
        e.preventDefault();
        const data = {
          patientId: form.patientId.value, time: form.time.value,
          duration: Number(form.duration.value) || 40, value: Number(form.value.value) || 0,
        };
        if (!data.patientId || data.patientId === '__new') return;
        if (form.kind.value === 'fixed') {
          D.createSeries({ ...data, startDate: form.date.value, interval: Number(form.interval.value) });
          toast('Horário fixo criado.');
        } else {
          store.put({ id: store.uid(), type: 'appt', ...data, date: form.date.value, status: 'scheduled', paid: false, notes: '' });
          toast('Atendimento avulso agendado.');
        }
        close();
      });
    },
  });
}

/* ══ Registro retroativo (sessão já realizada) ════════ */
export function pastSessionDialog(patientId) {
  const p = store.get(patientId);
  modal({
    title: 'Registrar sessão realizada',
    body: `
      <form class="form" id="f-past">
        <div class="grid2">
          <label class="field"><span>Data</span><input type="date" name="date" required value="${D.today()}" max="${D.today()}"></label>
          <label class="field"><span>Valor (R$)</span><input type="number" name="value" min="0" step="0.01" value="${esc(p?.defaultValue || store.settings().defaultValue || '')}"></label>
        </div>
        <label class="field"><span>Evolução / resumo da sessão</span><textarea name="notes" rows="5" placeholder="O que foi trabalhado, resposta do paciente, orientações…"></textarea></label>
        <label class="check"><input type="checkbox" name="paid"><span>Já foi pago</span></label>
      </form>`,
    footer: `<button class="btn ghost" data-close>Cancelar</button><button class="btn primary" form="f-past">Salvar registro</button>`,
    onMount(el, close) {
      const f = $('#f-past', el);
      f.addEventListener('submit', e => {
        e.preventDefault();
        store.put({
          id: store.uid(), type: 'appt', patientId, date: f.date.value, time: '', duration: 0,
          value: Number(f.value.value) || 0, status: 'done', paid: f.paid.checked, notes: f.notes.value.trim(),
        });
        close(); toast('Sessão registrada.');
      });
    },
  });
}

/* ══ Detalhe do atendimento ═══════════════════════════ */
export function apptDialog(occ0) {
  let occ = { ...occ0 };
  const p = store.get(occ.patientId) || { name: 'Paciente removido' };
  const series = occ.seriesId ? store.get(occ.seriesId) : null;

  modal({
    title: 'Atendimento',
    body: `<div id="appt-body"></div>`,
    onMount(el, close) {
      const body = $('#appt-body', el);
      const save = (patch, msg) => { occ = D.saveAppt(occ, patch); if (msg) toast(msg); draw(); };

      function draw() {
        const st = D.isPending(occ) ? 'pending' : occ.status;
        body.innerHTML = `
          <div class="appt-head">
            ${avatar(p, 52)}
            <div class="grow">
              <a class="appt-name" href="#/paciente/${esc(occ.patientId)}" data-close>${esc(p.name)}</a>
              <div class="muted">${esc(D.WD_LONG[D.wdOf(occ.date)])}, ${D.dmy(occ.date)}${occ.time ? ` · ${occ.time}–${D.endTime(occ)}` : ''}</div>
              <div class="chips">
                <span class="chip st-${st}">${st === 'pending' ? 'A confirmar' : D.STATUS_LABEL[occ.status]}</span>
                <span class="chip">${occ.seriesId ? icon('repeat', 13) + ' Horário fixo' : 'Avulso'}</span>
              </div>
            </div>
          </div>

          <div class="status-row" role="group" aria-label="Situação do atendimento">
            <button class="st-btn ok${occ.status === 'done' ? ' on' : ''}" data-st="done">${icon('check')} Realizado</button>
            <button class="st-btn bad${occ.status === 'missed' ? ' on' : ''}" data-st="missed">${icon('x')} Faltou</button>
            <button class="st-btn${occ.status === 'scheduled' ? ' on' : ''}" data-st="scheduled">${icon('clock')} Agendado</button>
          </div>

          <div class="grid2">
            <label class="field"><span>Valor (R$)</span><input type="number" min="0" step="0.01" name="value" value="${esc(occ.value)}"></label>
            <div class="field"><span>Pagamento</span>
              <button class="toggle${occ.paid ? ' on' : ''}" data-paid aria-pressed="${!!occ.paid}">${occ.paid ? icon('check', 16) + ' Pago' : 'Marcar como pago'}</button>
            </div>
          </div>
          ${occ.status === 'missed' ? `<label class="check"><input type="checkbox" name="charge"${occ.charge ? ' checked' : ''}><span>Cobrar esta falta</span></label>` : ''}

          <label class="field"><span>Evolução / resumo da sessão</span>
            <textarea name="notes" rows="5" placeholder="O que foi trabalhado, resposta do paciente, orientações ao responsável…">${esc(occ.notes)}</textarea>
          </label>

          <details class="more">
            <summary>Remarcar este atendimento</summary>
            <div class="grid3">
              <label class="field"><span>Data</span><input type="date" name="date" value="${esc(occ.date)}"></label>
              <label class="field"><span>Horário</span><input type="time" name="time" step="300" value="${esc(occ.time)}"></label>
              <label class="field"><span>Duração</span><input type="number" name="duration" min="0" step="5" value="${esc(occ.duration)}"></label>
            </div>
            <button class="btn small" data-move>Salvar novo horário</button>
            ${series ? `<p class="hint">Muda só este dia. Para mudar o horário fixo (${esc(D.seriesLabel(series).toLowerCase())}), abra o cadastro do paciente.</p>` : ''}
          </details>

          <div class="appt-actions">
            <button class="btn wa" data-wa>${icon('wa')} Lembrar responsável</button>
            <span class="grow"></span>
            <button class="btn ghost danger-text" data-del>${icon('trash', 16)} ${occ.seriesId ? 'Cancelar este dia' : 'Excluir'}</button>
            <button class="btn primary" data-done>Concluir</button>
          </div>`;
      }

      const flushFields = () => {
        const notes = $('[name=notes]', body).value.trim();
        const value = Number($('[name=value]', body).value) || 0;
        if (notes !== (occ.notes || '') || value !== (Number(occ.value) || 0)) occ = D.saveAppt(occ, { notes, value });
      };

      body.addEventListener('click', async e => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.st) { flushFields(); occ = D.setStatus(occ, b.dataset.st); draw(); }
        else if ('paid' in b.dataset) { flushFields(); save({ paid: !occ.paid, paidAt: occ.paid ? null : D.today() }); }
        else if ('move' in b.dataset) {
          flushFields();
          const date = $('[name=date]', body).value, time = $('[name=time]', body).value;
          if (!date) return;
          save({ date, time, duration: Number($('[name=duration]', body).value) || 0, origDate: occ.origDate || occ0.date }, 'Atendimento remarcado.');
        }
        else if ('wa' in b.dataset) {
          if (!p.phone) toast('Sem WhatsApp no cadastro — escolha o contato no WhatsApp.');
          WA.openWhatsApp(p.phone, WA.reminderMessage(occ));
        }
        else if ('del' in b.dataset) {
          if (!await confirmDialog(occ.seriesId ? 'Cancelar o atendimento deste dia? O horário fixo continua nas outras semanas.' : 'Excluir este atendimento?', { ok: occ.seriesId ? 'Cancelar este dia' : 'Excluir', danger: true })) return;
          D.deleteAppt(occ); close(); toast('Atendimento removido.');
        }
        else if ('done' in b.dataset) { flushFields(); close(); }
      });
      body.addEventListener('change', e => {
        if (e.target.name === 'charge') { flushFields(); save({ charge: e.target.checked }); }
        else if (e.target.name === 'notes' || e.target.name === 'value') flushFields();
      });
      draw();
    },
  });
}

/* ══ Editar horário fixo ══════════════════════════════ */
export function seriesDialog(s) {
  modal({
    title: 'Horário fixo',
    body: `
      <form class="form" id="f-series">
        <p class="muted">${esc(D.patientName(s.patientId))} · desde ${D.dmy(s.startDate)}</p>
        <div class="grid2">
          <label class="field"><span>Dia da semana</span>
            <select name="weekday">${D.WD_LONG.map((w, i) => `<option value="${i}"${i === s.weekday ? ' selected' : ''}>${w}</option>`).join('')}</select>
          </label>
          <label class="field"><span>Horário</span><input type="time" name="time" required step="300" value="${esc(s.time)}"></label>
        </div>
        <div class="grid3">
          <label class="field"><span>Duração (min)</span><input type="number" name="duration" min="5" step="5" value="${esc(s.duration)}"></label>
          <label class="field"><span>Valor (R$)</span><input type="number" name="value" min="0" step="0.01" value="${esc(s.value)}"></label>
          <label class="field"><span>Repetição</span>
            <select name="interval"><option value="1">Toda semana</option><option value="2"${s.interval === 2 ? ' selected' : ''}>A cada 15 dias</option></select>
          </label>
        </div>
        <p class="hint">As alterações valem de hoje em diante. O histórico já realizado não muda.</p>
      </form>`,
    footer: `<button class="btn ghost danger-text" data-end>Encerrar horário</button><span class="grow"></span><button class="btn ghost" data-close>Cancelar</button><button class="btn primary" form="f-series">Salvar</button>`,
    onMount(el, close) {
      const f = $('#f-series', el);
      f.addEventListener('submit', e => {
        e.preventDefault();
        D.changeSeries(s, {
          weekday: Number(f.weekday.value), time: f.time.value, duration: Number(f.duration.value) || 40,
          value: Number(f.value.value) || 0, interval: Number(f.interval.value),
        });
        close(); toast('Horário fixo atualizado.');
      });
      $('[data-end]', el).addEventListener('click', async () => {
        if (!await confirmDialog('Encerrar este horário fixo? Os atendimentos futuros saem da agenda; o histórico permanece.', { ok: 'Encerrar', danger: true })) return;
        D.endSeries(s); close(); toast('Horário fixo encerrado.');
      });
    },
  });
}

/* ══ Enviar texto pelo WhatsApp (com prévia editável) ═ */
export function sendDialog({ title, text, phone = '', phoneLabel = 'Número de destino' }) {
  modal({
    title,
    body: `
      <div class="form">
        <label class="field"><span>Mensagem</span><textarea name="text" rows="12" class="mono">${esc(text)}</textarea></label>
        <label class="field"><span>${esc(phoneLabel)}</span><input name="phone" inputmode="tel" value="${esc(phone)}" placeholder="Em branco = escolher o contato no WhatsApp"></label>
      </div>`,
    footer: `<button class="btn ghost" data-copy>Copiar texto</button><span class="grow"></span><button class="btn wa" data-send>${icon('wa')} Abrir no WhatsApp</button>`,
    onMount(el, close) {
      $('[data-copy]', el).addEventListener('click', async () => {
        try { await navigator.clipboard.writeText($('[name=text]', el).value); toast('Texto copiado.'); } catch { toast('Não consegui copiar.', 'bad'); }
      });
      $('[data-send]', el).addEventListener('click', () => {
        WA.openWhatsApp($('[name=phone]', el).value, $('[name=text]', el).value);
        close();
      });
    },
  });
}

export { money };
