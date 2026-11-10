/**
 * store.js — camada de dados.
 *
 * Tudo é um "item" { id, type, updatedAt, deleted?, ...campos }.
 *   type: 'patient' | 'series' | 'appt' | 'plan' | 'settings'
 *
 * Local  : IndexedDB (sempre ligado; funciona offline).
 * Nuvem  : Firebase Firestore (opcional) em users/{uid}/items/{id},
 *          com login Google. Conflitos: vence o updatedAt mais recente.
 *          Exclusões viram "lápides" (deleted:true) para sincronizar.
 */

const DB_NAME = 'fono-em-dia';
const STORE = 'items';
const CFG_KEY = 'fed_firebase_config';
const FB = 'https://www.gstatic.com/firebasejs/10.14.1/';

const items = new Map();
const subs = new Set();
let idb = null;

const cloud = { configured: false, ready: false, user: null, error: '', syncing: false, api: null, unsub: null };

/* ── IndexedDB ────────────────────────────────────────── */
function openIdb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
function tx(mode, fn) {
  return new Promise((resolve, reject) => {
    if (!idb) return resolve();
    const t = idb.transaction(STORE, mode);
    const r = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(r?.result);
    t.onerror = () => reject(t.error);
  });
}
const idbPut = item => tx('readwrite', s => s.put(item)).catch(console.error);
const idbAll = () => tx('readonly', s => s.getAll());

/* ── API pública ──────────────────────────────────────── */
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)).replace(/-/g, '').slice(0, 20);

export async function init() {
  try {
    idb = await openIdb();
    ((await idbAll()) || []).forEach(i => items.set(i.id, i));
    navigator.storage?.persist?.().catch(() => {});
  } catch (e) {
    console.error('IndexedDB indisponível', e);
  }
  const cfg = getCloudConfig();
  if (cfg) connectCloud(cfg).catch(e => { cloud.error = e.message; emit(); });
}

/** Carrega itens direto na memória (usado pelo agendador em Node, fora do navegador). */
export function load(list) { items.clear(); list.forEach(i => i?.id && items.set(i.id, i)); }

export const all = type => [...items.values()].filter(i => i.type === type && !i.deleted);
export const get = id => { const i = items.get(id); return i && !i.deleted ? i : null; };
export const raw = () => [...items.values()];

export function put(item, { silent = false } = {}) {
  const clean = JSON.parse(JSON.stringify(item)); // remove undefined (Firestore não aceita)
  clean.updatedAt = Date.now();
  items.set(clean.id, clean);
  idbPut(clean);
  cloudPut(clean);
  if (!silent) emit();
  return clean;
}
export function remove(id) {
  const i = items.get(id);
  if (i) put({ id, type: i.type, deleted: true });
}
export function onChange(fn) { subs.add(fn); return () => subs.delete(fn); }
function emit() { subs.forEach(fn => { try { fn(); } catch (e) { console.error(e); } }); }

/* Configurações (item único) */
export const DEFAULT_SETTINGS = {
  id: 'settings', type: 'settings',
  name: '', crfa: '', phone: '', photo: '',
  dayStart: 7, dayEnd: 20, defaultValue: 0, defaultDuration: 40, chargeMissed: false,
  // envio automático (gateway HTTP de WhatsApp, ex.: CallMeBot)
  autoKey: '', autoDaily: false, autoNames: 'full', lastDaySent: '', appUrl: '',
  autoUrl: 'https://api.callmebot.com/whatsapp.php?phone={phone}&text={text}&apikey={apikey}',
  tplReminder: 'Olá, {responsavel}! Passando para lembrar do atendimento de fonoaudiologia de {paciente} {dia} às {hora}. Qualquer imprevisto, me avise. 💜\n{fono}',
  tplBilling: 'Olá, {responsavel}! Segue o resumo dos atendimentos de {paciente} em {mes}:\n{sessoes}\n\nTotal: {total}\nEm aberto: {pendente}\n\nObrigada! 💜\n{fono}',
};
export const settings = () => ({ ...DEFAULT_SETTINGS, ...(items.get('settings') || {}) });
export const saveSettings = patch => put({ ...settings(), ...patch });

/* ── Backup ───────────────────────────────────────────── */
export function exportBackup() {
  return JSON.stringify({ app: 'fono-em-dia', version: 1, exportedAt: new Date().toISOString(), items: raw() }, null, 1);
}
export function importBackup(data) {
  if (!data || data.app !== 'fono-em-dia' || !Array.isArray(data.items)) throw new Error('Arquivo não reconhecido.');
  let n = 0;
  data.items.forEach(i => {
    if (!i?.id || !i.type) return;
    const cur = items.get(i.id);
    if (!cur || (cur.updatedAt || 0) <= (i.updatedAt || 0)) { applyLocal(i); cloudPut(i); n++; }
  });
  emit();
  return n;
}
function applyLocal(i) { items.set(i.id, i); idbPut(i); }

/* ── Nuvem (Firebase, opcional) ───────────────────────── */
export function getCloudConfig() {
  try { return JSON.parse(localStorage.getItem(CFG_KEY) || 'null'); } catch { return null; }
}
/** Aceita o trecho "const firebaseConfig = {...}" copiado do console do Firebase. */
export function parseCloudConfig(text) {
  const cfg = {};
  for (const k of ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId']) {
    const m = String(text).match(new RegExp(`["']?${k}["']?\\s*:\\s*["']([^"']+)["']`));
    if (m) cfg[k] = m[1];
  }
  if (!cfg.apiKey || !cfg.projectId || !cfg.appId) throw new Error('Não encontrei apiKey, projectId e appId no texto colado.');
  if (!cfg.authDomain) cfg.authDomain = `${cfg.projectId}.firebaseapp.com`;
  return cfg;
}
export function saveCloudConfig(cfg) {
  if (cfg) localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
  else localStorage.removeItem(CFG_KEY);
}
export const cloudState = () => ({
  configured: cloud.configured, ready: cloud.ready, error: cloud.error, syncing: cloud.syncing,
  email: cloud.user?.email || '',
});

export async function connectCloud(cfg) {
  cloud.configured = true; cloud.error = '';
  const [appMod, authMod, fsMod] = await Promise.all([
    import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js'), import(FB + 'firebase-firestore.js'),
  ]);
  const app = appMod.initializeApp(cfg);
  const auth = authMod.getAuth(app);
  let fs;
  try {
    fs = fsMod.initializeFirestore(app, {
      localCache: fsMod.persistentLocalCache({ tabManager: fsMod.persistentMultipleTabManager() }),
    });
  } catch { fs = fsMod.getFirestore(app); }
  cloud.api = { auth, fs, authMod, fsMod };
  cloud.ready = true;

  authMod.onAuthStateChanged(auth, user => {
    cloud.user = user;
    cloud.unsub?.(); cloud.unsub = null;
    if (user) startSync(user);
    emit();
  });
}

function startSync(user) {
  const { fs, fsMod } = cloud.api;
  const col = fsMod.collection(fs, 'users', user.uid, 'items');
  let first = true;
  cloud.syncing = true;
  cloud.unsub = fsMod.onSnapshot(col, snap => {
    let changed = false;
    const take = d => {
      const r = d.data();
      const cur = items.get(r.id);
      if (!cur || (cur.updatedAt || 0) < (r.updatedAt || 0)) { applyLocal(r); changed = true; }
    };
    if (first) {
      first = false;
      const remote = new Map(snap.docs.map(d => [d.id, d.data()]));
      // envia o que só existe (ou é mais novo) neste aparelho
      items.forEach(l => {
        const r = remote.get(l.id);
        if (!r || (r.updatedAt || 0) < (l.updatedAt || 0)) cloudPut(l);
      });
      snap.docs.forEach(take);
      cloud.syncing = false;
      changed = true;
    } else {
      snap.docChanges().forEach(c => { if (c.type !== 'removed') take(c.doc); });
    }
    if (changed) emit();
  }, err => { cloud.error = err.message; cloud.syncing = false; emit(); });
}

function cloudPut(item) {
  if (!cloud.user || !cloud.api) return;
  const { fs, fsMod } = cloud.api;
  fsMod.setDoc(fsMod.doc(fs, 'users', cloud.user.uid, 'items', item.id), item)
    .catch(e => { cloud.error = e.message; emit(); });
}

export async function cloudSignIn() {
  const { auth, authMod } = cloud.api;
  await authMod.signInWithPopup(auth, new authMod.GoogleAuthProvider());
}
export async function cloudSignOut() {
  const { auth, authMod } = cloud.api;
  await authMod.signOut(auth);
}
