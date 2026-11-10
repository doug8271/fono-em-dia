/**
 * Agendador: lê os dados da nuvem (Firestore) e manda a agenda do dia
 * (horário e paciente) para o WhatsApp da própria fono.
 * Roda no GitHub Actions (.github/workflows/agenda-whatsapp.yml).
 *
 * Precisa de:
 *   - segredo FIREBASE_SERVICE_ACCOUNT com o JSON da conta de serviço do projeto Firebase
 *   - TZ=America/Sao_Paulo (definido no workflow), para "hoje" ser o dia no Brasil
 *   - no app: Ajustes → Agenda do dia no WhatsApp preenchido e ligado
 *
 * Uso:  node scripts/enviar-agenda.mjs            envia se estiver na hora
 *       node scripts/enviar-agenda.mjs --dry      só mostra o que enviaria
 *       node scripts/enviar-agenda.mjs --force    reenvia hoje, mesmo se já tiver saído
 */
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import * as store from '../js/store.js';
import * as auto from '../js/auto.js';

const dry = process.argv.includes('--dry');
const force = process.argv.includes('--force');

const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
if (!raw) {
  // Sem a nuvem configurada não há o que enviar; sai sem erro para o GitHub não mandar alerta de falha todo dia.
  console.log('Segredo FIREBASE_SERVICE_ACCOUNT ainda não configurado — nada a fazer (veja "Envio automático" no LEIA-ME.md).');
  process.exit(0);
}
initializeApp({ credential: cert(JSON.parse(raw)) });
const db = getFirestore();

const users = await db.collection('users').listDocuments();
if (!users.length) console.log('Nenhum dado na nuvem ainda (a sincronização já foi ligada no app?).');

let failed = false;
for (const user of users) {
  const tag = user.id.slice(0, 6) + '…';
  try {
    const snap = await user.collection('items').get();
    store.load(snap.docs.map(d => d.data()));
    if (!auto.configured() || !store.settings().autoDaily) { console.log(`[${tag}] envio automático desligado no app — pulando.`); continue; }
    if (force) store.load([...store.raw().filter(i => i.id !== 'settings'), { ...store.settings(), lastDaySent: '' }]);

    const m = auto.due();
    if (!m) { console.log(`[${tag}] nada para enviar agora (já enviado hoje, ou dia sem atendimentos).`); continue; }
    if (dry) { console.log(`[${tag}] enviaria a agenda de ${m.key}:\n${m.text}`); continue; }

    await auto.run();
    // grava o "já enviado" para o app e as próximas execuções não repetirem
    await user.collection('items').doc('settings').set(JSON.parse(JSON.stringify(store.settings())));
    console.log(`[${tag}] agenda de ${m.key} enviada.`);
  } catch (e) {
    failed = true;
    console.error(`[${tag}] falhou: ${e.message}`);
  }
}
process.exit(failed ? 1 : 0);
