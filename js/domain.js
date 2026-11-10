/**
 * domain.js — regras de negócio: datas, horários fixos (recorrência),
 * atendimentos, financeiro e importação do app antigo.
 *
 * Horário fixo ("series"): { patientId, weekday 0-6, time, duration, value,
 *   startDate, endDate|null, interval (1 = toda semana, 2 = quinzenal) }
 *
 * Atendimento ("appt"): sessão concreta. Os atendimentos de um horário fixo
 *   são VIRTUAIS até serem alterados (confirmados, remarcados, anotados…);
 *   nesse momento são gravados com o id determinístico `${seriesId}_${data}`,
 *   o que evita duplicatas entre aparelhos.
 *
 * status: 'scheduled' | 'done' | 'missed' | 'canceled'
 */
import * as store from './store.js';

/* ── Datas (sempre no fuso local, formato YYYY-MM-DD) ─── */
const pad = n => String(n).padStart(2, '0');
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const today = () => ymd(new Date());
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
export const weekStart = s => { const d = parse(s); return addDays(s, -((d.getDay() + 6) % 7)); }; // segunda
export const monthStart = s => s.slice(0, 8) + '01';
export const monthEnd = s => { const d = parse(s); return ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0)); };
export const addMonths = (s, n) => { const d = parse(s); return ymd(new Date(d.getFullYear(), d.getMonth() + n, 1)); };
export const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);

export const WD = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const WD_LONG = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
export const WD_PLURAL = ['domingos', 'segundas', 'terças', 'quartas', 'quintas', 'sextas', 'sábados'];
export const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const dm = s => { const [, m, d] = s.split('-'); return `${d}/${m}`; };
export const dmy = s => s ? s.split('-').reverse().join('/') : '';
export const wdOf = s => parse(s).getDay();
export const monthLabel = s => { const d = parse(s); return `${MONTHS[d.getMonth()]} de ${d.getFullYear()}`; };
export const relDay = s => {
  const n = diffDays(today(), s);
  return n === 0 ? 'hoje' : n === 1 ? 'amanhã' : n === -1 ? 'ontem' : `${WD_LONG[wdOf(s)]}, ${dm(s)}`;
};
export const toMin = t => { if (!t) return 0; const [h, m] = t.split(':').map(Number); return h * 60 + (m || 0); };
export const fromMin = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
export const endTime = o => o.time ? fromMin(toMin(o.time) + (o.duration || 0)) : '';

export function ageOf(birth) {
  if (!birth) return '';
  const b = parse(birth), n = new Date();
  let m = (n.getFullYear() - b.getFullYear()) * 12 + n.getMonth() - b.getMonth() - (n.getDate() < b.getDate() ? 1 : 0);
  if (m < 0) return '';
  const y = Math.floor(m / 12); m %= 12;
  return y ? `${y}a${m ? ' ' + m + 'm' : ''}` : `${m}m`;
}

/* ── Pacientes ────────────────────────────────────────── */
export const patients = ({ archived = false } = {}) =>
  store.all('patient').filter(p => !!p.archived === archived).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
export const patientName = id => store.get(id)?.name || 'Paciente removido';

/* ── Horários fixos ───────────────────────────────────── */
export const seriesOf = patientId => store.all('series').filter(s => s.patientId === patientId);
export const activeSeriesOf = patientId => seriesOf(patientId).filter(s => !s.endDate || s.endDate >= today());
export const seriesLabel = s =>
  `${everyLabel(s.weekday, s.interval)} às ${s.time}`;
export const everyLabel = (wd, interval) =>
  `${interval === 2 ? 'A cada 15 dias, ' : wd === 0 || wd === 6 ? 'Todo ' : 'Toda '}${WD_LONG[wd]}`;

function seriesDates(s, from, to) {
  const out = [];
  const start = s.startDate > from ? s.startDate : from;
  const end = s.endDate && s.endDate < to ? s.endDate : to;
  if (start > end) return out;
  let d = addDays(start, (s.weekday - wdOf(start) + 7) % 7);
  const step = 7 * (s.interval || 1);
  if (step > 7) {
    // alinha com a primeira ocorrência da série
    const first = addDays(s.startDate, (s.weekday - wdOf(s.startDate) + 7) % 7);
    const off = ((diffDays(first, d) % step) + step) % step;
    if (off) d = addDays(d, step - off);
  }
  for (; d <= end; d = addDays(d, step)) out.push(d);
  return out;
}

/**
 * Atendimentos (concretos + virtuais) entre duas datas, em ordem cronológica.
 * `canceled` só entra se includeCanceled = true.
 */
export function occurrences(from, to, { patientId = null, includeCanceled = false } = {}) {
  const out = [];
  const appts = store.all('appt');
  for (const a of appts) {
    if (a.date < from || a.date > to) continue;
    if (patientId && a.patientId !== patientId) continue;
    if (a.status === 'canceled' && !includeCanceled) continue;
    out.push(a);
  }
  for (const s of store.all('series')) {
    if (patientId && s.patientId !== patientId) continue;
    const p = store.get(s.patientId);
    if (!p) continue;
    for (const date of seriesDates(s, from, to)) {
      const id = `${s.id}_${date}`;
      if (store.get(id)) continue; // já materializado (talvez em outra data)
      if (p.archived && date >= today()) continue;
      out.push({
        id, type: 'appt', seriesId: s.id, patientId: s.patientId, date, time: s.time,
        duration: s.duration, value: s.value, status: 'scheduled', paid: false, notes: '', virtual: true,
      });
    }
  }
  return out.sort((a, b) => (a.date + (a.time || '99')).localeCompare(b.date + (b.time || '99')));
}

/** Grava (materializa) um atendimento aplicando as alterações. */
export function saveAppt(occ, patch = {}, opts) {
  const { virtual, ...base } = occ;
  return store.put({ ...base, type: 'appt', ...patch }, opts);
}
export function setStatus(occ, status) {
  const patch = { status };
  if (status === 'missed') patch.charge = !!store.settings().chargeMissed;
  return saveAppt(occ, patch);
}
export function deleteAppt(occ) {
  if (occ.seriesId) saveAppt(occ, { status: 'canceled' }); // mantém o "buraco" na série
  else store.remove(occ.id);
}

export const isPending = o => o.status === 'scheduled' && o.date < today();
export const isBillable = o => o.status === 'done' || (o.status === 'missed' && o.charge);
export const STATUS_LABEL = { scheduled: 'Agendado', done: 'Realizado', missed: 'Faltou', canceled: 'Cancelado' };

/** Atendimentos passados que ainda não foram confirmados (até 60 dias atrás). */
export const pendingConfirmation = () => occurrences(addDays(today(), -60), addDays(today(), -1)).filter(isPending);

export function createSeries({ patientId, startDate, time, duration, value, interval = 1 }) {
  return store.put({
    id: store.uid(), type: 'series', patientId, weekday: wdOf(startDate), time,
    duration: Number(duration) || 40, value: Number(value) || 0, startDate, endDate: null, interval,
  });
}
/** Altera um horário fixo "daqui pra frente": o passado fica como estava. */
export function changeSeries(s, patch) {
  const t = today();
  if (s.startDate >= t) return store.put({ ...s, ...patch });
  store.put({ ...s, endDate: addDays(t, -1) });
  return store.put({ ...s, ...patch, id: store.uid(), startDate: t, endDate: s.endDate || null });
}
export function endSeries(s) {
  const t = today();
  if (s.startDate >= t) store.remove(s.id);
  else store.put({ ...s, endDate: addDays(t, -1) });
}

/* ── Financeiro ───────────────────────────────────────── */
export function finance(from, to, patientId = null) {
  const list = occurrences(from, to, { patientId });
  const r = { billed: 0, received: 0, open: 0, forecast: 0, done: 0, missed: 0, pending: 0, items: [], byPatient: new Map() };
  for (const o of list) {
    const v = Number(o.value) || 0;
    let row = r.byPatient.get(o.patientId);
    if (!row) r.byPatient.set(o.patientId, row = { patientId: o.patientId, sessions: 0, billed: 0, received: 0, open: 0, items: [] });
    if (o.status === 'done') r.done++;
    if (o.status === 'missed') r.missed++;
    if (isBillable(o)) {
      r.billed += v; row.billed += v; row.sessions++;
      if (o.paid) { r.received += v; row.received += v; } else { r.open += v; row.open += v; }
      r.items.push(o); row.items.push(o);
    } else if (o.status === 'scheduled') {
      if (o.date < today()) r.pending++;
      r.forecast += v;
    }
  }
  r.rows = [...r.byPatient.values()].sort((a, b) => patientName(a.patientId).localeCompare(patientName(b.patientId), 'pt-BR'));
  return r;
}

/* ── Importação do app antigo (fonoDB / "Livro de Registros") ── */
export function importLegacy(db) {
  if (!db || !Array.isArray(db.patients)) throw new Error('Livro de Registros não reconhecido.');
  let np = 0, nc = 0;
  const base = store.all('patient').length;
  db.patients.forEach((p, i) => {
    if (!p?.name) return;
    const pid = store.uid();
    store.put({ id: pid, type: 'patient', name: p.name, photo: p.photo || '', archived: !!p.archived, color: base + i }, { silent: true });
    np++;
    (p.consultations || []).forEach(c => {
      if (!c?.date) return;
      store.put({
        id: store.uid(), type: 'appt', patientId: pid, date: c.date, time: '', duration: 0,
        value: Number(c.val) || 0, status: 'done', paid: true, notes: c.desc || '',
      }, { silent: true });
      nc++;
    });
  });
  store.saveSettings({}); // dispara atualização
  return { patients: np, sessions: nc };
}
