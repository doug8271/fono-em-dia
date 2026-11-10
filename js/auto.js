/**
 * auto.js — envio automático, todo dia de manhã, da agenda do dia para o
 * WhatsApp da própria fono (só horário e paciente, sem valores).
 * Usa um gateway HTTP gratuito (padrão: CallMeBot), sem abrir o WhatsApp.
 *
 * Roda igual no navegador (ao abrir o app, como reserva) e no agendador do
 * GitHub Actions (scripts/enviar-agenda.mjs), que é quem garante o horário.
 * O dia já enviado fica em settings.lastDaySent, que sincroniza entre os dois,
 * então a mensagem nunca sai duplicada.
 */
import * as store from './store.js';
import * as D from './domain.js';
import * as WA from './whatsapp.js';

const inBrowser = typeof window !== 'undefined';
export const FROM_HOUR = 5; // antes disso não envia

export function configured() {
  const s = store.settings();
  return !!(s.autoKey && WA.normalizePhone(s.phone) && s.autoUrl);
}

export function gatewayUrl(text) {
  const s = store.settings();
  const map = { phone: '+' + WA.normalizePhone(s.phone), text: encodeURIComponent(text), apikey: encodeURIComponent(s.autoKey) };
  return s.autoUrl.replace(/\{(phone|text|apikey)\}/g, (_, k) => k === 'phone' ? encodeURIComponent(map[k]) : map[k]);
}

/** Envia um texto pelo gateway. No navegador a resposta é opaca (CORS): só dá para saber se a rede falhou. */
export async function send(text) {
  if (!configured()) throw new Error('Envio automático não configurado.');
  const res = await fetch(gatewayUrl(text), inBrowser ? { mode: 'no-cors' } : {});
  if (!inBrowser) {
    const body = await res.text();
    if (!res.ok || /error|invalid|not active|apikey is not/i.test(body)) throw new Error(`O serviço recusou (${res.status}): ${body.replace(/<[^>]+>/g, ' ').trim().slice(0, 200)}`);
  }
  return true;
}

/** Endereço do app a partir da página atual (só endereços públicos, https). */
export function currentAppUrl() {
  if (!inBrowser || location.protocol !== 'https:') return '';
  return location.origin + location.pathname.replace(/index\.html$/, '');
}

/** Acrescenta o link do app (se houver) ao fim de uma mensagem. */
export function withLink(text, s = store.settings()) {
  const url = String(s.appUrl || '').trim();
  return url ? `${text}\n\nAbrir o app: ${url}` : text;
}

/** Texto completo da agenda do dia: horários, pacientes e link do app. */
export function dailyText(date, s = store.settings()) {
  return withLink(WA.dayMessage(date, s.autoNames), s);
}

/** Mensagem do dia, se estiver na hora e ainda não tiver saído. Dias sem atendimento não geram mensagem. */
export function due(now = new Date()) {
  const s = store.settings();
  const t = D.ymd(now);
  if (!configured() || !s.autoDaily || now.getHours() < FROM_HOUR || s.lastDaySent === t) return null;
  if (!D.occurrences(t, t).length) return null;
  return { key: t, text: dailyText(t, s) };
}

/** Envia a agenda do dia se for a hora. Retorna a mensagem enviada ou null. */
export async function run(now = new Date()) {
  const m = due(now);
  if (!m) return null;
  await send(m.text);
  store.saveSettings({ lastDaySent: m.key });
  return m;
}
