/**
 * whatsapp.js — monta mensagens e abre o WhatsApp já com o texto pronto.
 * (Link oficial wa.me: gratuito, sem servidor; o envio é confirmado com um toque.)
 */
import * as store from './store.js';
import * as D from './domain.js';
import { money } from './ui.js';

export function normalizePhone(p) {
  let d = String(p || '').replace(/\D/g, '').replace(/^0+/, '');
  if (d.length === 10 || d.length === 11) d = '55' + d;
  return d;
}
export function waLink(phone, text) {
  const n = normalizePhone(phone);
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
}
export function openWhatsApp(phone, text) {
  window.open(waLink(phone, text), '_blank', 'noopener');
}

const fill = (tpl, map) => tpl.replace(/\{(\w+)\}/g, (m, k) => (k in map ? map[k] : m));
const firstName = n => String(n || '').trim().split(/\s+/)[0] || '';

/** Como o nome do paciente aparece: 'full' | 'first' | 'initials'. */
export function shownName(patientId, mode = 'full') {
  const n = D.patientName(patientId);
  if (mode === 'first') return firstName(n);
  if (mode === 'initials') return n.trim().split(/\s+/).map(w => w[0].toUpperCase() + '.').join('');
  return n;
}

/** Agenda da semana (para a própria fono). */
export function weekMessage(weekStartDate, names = 'full') {
  const from = weekStartDate, to = D.addDays(from, 6);
  const occ = D.occurrences(from, to);
  const lines = [`*Agenda da semana* (${D.dm(from)} a ${D.dm(to)})`];
  let total = 0;
  for (let i = 0; i < 7; i++) {
    const day = D.addDays(from, i);
    const list = occ.filter(o => o.date === day);
    if (!list.length) continue;
    lines.push('', `*${D.WD[D.wdOf(day)]} ${D.dm(day)}*`);
    list.forEach(o => {
      total += Number(o.value) || 0;
      const mark = o.status === 'done' ? ' ✓' : o.status === 'missed' ? ' (faltou)' : '';
      lines.push(`• ${o.time || '--:--'} ${shownName(o.patientId, names)}${o.seriesId ? '' : ' (avulso)'}${mark}`);
    });
  }
  if (!occ.length) lines.push('', 'Nenhum atendimento marcado.');
  else lines.push('', `${occ.length} atendimento${occ.length > 1 ? 's' : ''} · previsão ${money(total)}`);
  return lines.join('\n');
}

/** Agenda de um dia, para a própria fono: só horário e paciente, sem valores. */
export function dayMessage(date, names = 'full') {
  const occ = D.occurrences(date, date);
  const lines = [`*Agenda de ${D.relDay(date)}* · ${D.WD_LONG[D.wdOf(date)]}, ${D.dm(date)}`, ''];
  occ.forEach(o => lines.push(`${o.time || '--:--'}  ${shownName(o.patientId, names)}`));
  if (!occ.length) lines.push('Nenhum atendimento marcado.');
  else lines.push('', `${occ.length} atendimento${occ.length > 1 ? 's' : ''}`);
  return lines.join('\n');
}

/** Lembrete para o responsável. */
export function reminderMessage(o) {
  const p = store.get(o.patientId) || {};
  const s = store.settings();
  return fill(s.tplReminder, {
    responsavel: firstName(p.guardian) || firstName(p.name),
    paciente: firstName(p.name),
    dia: D.relDay(o.date),
    hora: o.time || '',
    fono: s.name || '',
  }).trim();
}

/** Resumo/cobrança do mês para o responsável. */
export function billingMessage(patientId, monthDate) {
  const p = store.get(patientId) || {};
  const s = store.settings();
  const f = D.finance(D.monthStart(monthDate), D.monthEnd(monthDate), patientId);
  const sessoes = f.items.map(o => `• ${D.dm(o.date)} — ${money(o.value)}${o.status === 'missed' ? ' (falta)' : ''}${o.paid ? ' ✓ pago' : ''}`).join('\n');
  return fill(s.tplBilling, {
    responsavel: firstName(p.guardian) || firstName(p.name),
    paciente: firstName(p.name),
    mes: D.monthLabel(monthDate),
    sessoes: sessoes || '(sem atendimentos)',
    total: money(f.billed),
    pendente: money(f.open),
    fono: s.name || '',
  }).trim();
}
