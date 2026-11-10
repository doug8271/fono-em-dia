/**
 * Ajustes — perfil, agenda, mensagens, sincronização na nuvem, backup e importação.
 */
import * as store from '../store.js';
import * as D from '../domain.js';
import * as WA from '../whatsapp.js';
import * as auto from '../auto.js';
import { $, esc, icon, toast, confirmDialog, download, fileToThumb, dataUrlBytes, fmtBytes } from '../ui.js';

const LEGACY_KEY = 'fonoDB';

/** Aceita "seu-usuario.github.io/fono-em-dia" e completa com https://; vazio = sem link. */
function cleanUrl(v) {
  const u = String(v || '').trim();
  if (!u) return '';
  return /^https?:\/\//i.test(u) ? u : 'https://' + u;
}

/** Mensagem de hoje (ou um exemplo, se hoje não tiver atendimentos). */
function previewText(isTest = false) {
  const s = store.settings();
  const t = D.today();
  if (D.occurrences(t, t).length) return (isTest ? '🔔 Teste do Fono em Dia\n\n' : '') + auto.dailyText(t, s);
  const ex = [['08:00', 'Gustavo Almeida'], ['14:00', 'Ana Beatriz Souza']].map(([h, n]) => `${h}  ${s.autoNames === 'first' ? n.split(' ')[0] : s.autoNames === 'initials' ? n.split(' ').map(w => w[0] + '.').join('') : n}`);
  return auto.withLink(`${isTest ? '🔔 Teste do Fono em Dia — hoje não há atendimentos, então segue um exemplo:\n\n' : ''}*Agenda de hoje* · ${D.WD_LONG[D.wdOf(t)]}, ${D.dm(t)}\n\n${ex.join('\n')}\n\n2 atendimentos`, s);
}

export default function ajustes(view) {
  const s = store.settings();
  const c = store.cloudState();
  const cfg = store.getCloudConfig();
  const theme = localStorage.getItem('fed_theme') || '';
  let legacy = null;
  try { legacy = JSON.parse(localStorage.getItem(LEGACY_KEY) || 'null'); } catch { /* ignora */ }
  const legacyCount = legacy?.patients?.length || 0;
  const counts = { p: store.all('patient').length, a: store.all('appt').length, s: store.all('series').length, pl: store.all('plan').length };

  view.innerHTML = `
    <div class="page page-narrow">
      <header class="page-head"><div><p class="eyebrow">Ajustes</p><h1>Do seu jeito</h1></div></header>

      <section class="card">
        <div class="card-head"><h2>Perfil profissional</h2></div>
        <form class="form" id="f-profile">
          <div class="photo-row">
            <span class="avatar" style="width:64px;height:64px;--c:var(--brand)" id="me-prev">${s.photo ? `<img src="${esc(s.photo)}" alt="">` : esc((s.name || 'F')[0].toUpperCase())}</span>
            <label class="btn ghost small">Escolher foto<input type="file" accept="image/*" id="me-photo" hidden></label>
          </div>
          <div class="grid2">
            <label class="field"><span>Nome</span><input name="name" value="${esc(s.name)}" placeholder="Como aparece nos relatórios" autocomplete="off"></label>
            <label class="field"><span>CRFa</span><input name="crfa" value="${esc(s.crfa)}" placeholder="Ex.: 12345-SP" autocomplete="off"></label>
          </div>
          <label class="field"><span>Seu WhatsApp</span><input name="phone" inputmode="tel" value="${esc(s.phone)}" placeholder="(11) 91234-5678 — para receber a agenda da semana" autocomplete="off"></label>
          <h3>Agenda</h3>
          <div class="grid4">
            <label class="field"><span>Início do dia</span><input type="number" name="dayStart" min="0" max="23" value="${esc(s.dayStart)}"></label>
            <label class="field"><span>Fim do dia</span><input type="number" name="dayEnd" min="1" max="24" value="${esc(s.dayEnd)}"></label>
            <label class="field"><span>Duração padrão (min)</span><input type="number" name="defaultDuration" min="5" step="5" value="${esc(s.defaultDuration)}"></label>
            <label class="field"><span>Valor padrão (R$)</span><input type="number" name="defaultValue" min="0" step="0.01" value="${esc(s.defaultValue || '')}"></label>
          </div>
          <label class="check"><input type="checkbox" name="chargeMissed"${s.chargeMissed ? ' checked' : ''}><span>Cobrar faltas por padrão (dá para mudar em cada atendimento)</span></label>
          <h3>Mensagens do WhatsApp</h3>
          <label class="field"><span>Lembrete para o responsável</span><textarea name="tplReminder" rows="4">${esc(s.tplReminder)}</textarea></label>
          <label class="field"><span>Resumo / cobrança do mês</span><textarea name="tplBilling" rows="6">${esc(s.tplBilling)}</textarea></label>
          <p class="hint">Campos automáticos: <code>{responsavel}</code> <code>{paciente}</code> <code>{dia}</code> <code>{hora}</code> <code>{mes}</code> <code>{sessoes}</code> <code>{total}</code> <code>{pendente}</code> <code>{fono}</code></p>
          <div class="btn-row"><button class="btn primary">Salvar ajustes</button></div>
        </form>
      </section>

      <section class="card">
        <div class="card-head"><h2>Aparência</h2></div>
        <div class="seg">
          ${[['', 'Automático'], ['light', 'Claro'], ['dark', 'Escuro']].map(([v, l]) => `<label><input type="radio" name="theme" value="${v}"${theme === v ? ' checked' : ''}><span>${l}</span></label>`).join('')}
        </div>
      </section>

      <section class="card" id="auto">
        <div class="card-head"><h2>${icon('wa')} Agenda do dia no WhatsApp</h2>
          <span class="chip ${s.autoDaily && auto.configured() ? 'st-done' : ''}">${s.autoDaily && auto.configured() ? 'Ligado' : 'Desligado'}</span></div>
        <p>Todo dia de manhã chega no <b>seu</b> WhatsApp a lista de atendimentos do dia — só horário e paciente, sem valores. Dias sem atendimento não geram mensagem. Os lembretes para os responsáveis continuam abrindo a conversa para você revisar.</p>
        <div class="wa-preview" aria-label="Exemplo da mensagem">${esc(previewText()).replace(/\*([^*]+)\*/g, '<b>$1</b>').replace(/\n/g, '<br>')}</div>
        <ol class="steps">
          <li>Salve o contato do serviço gratuito <b>CallMeBot</b> — o número atual fica em <b>callmebot.com</b>, na página “Free WhatsApp API”.</li>
          <li>Pelo seu WhatsApp, mande para esse contato: <code>I allow callmebot to send me messages</code></li>
          <li>Ele responde com a sua <b>APIKEY</b>. Cole abaixo e toque em “Enviar teste”.</li>
        </ol>
        <form class="form" id="f-auto">
          <div class="grid2">
            <label class="field"><span>APIKEY recebida</span><input name="autoKey" value="${esc(s.autoKey)}" inputmode="numeric" autocomplete="off" placeholder="Ex.: 1234567"></label>
            <label class="field"><span>Como mostrar o paciente</span>
              <select name="autoNames">
                ${[['full', 'Nome completo'], ['first', 'Só o primeiro nome'], ['initials', 'Só as iniciais']].map(([v, l]) => `<option value="${v}"${s.autoNames === v ? ' selected' : ''}>${l}</option>`).join('')}
              </select></label>
          </div>
          <label class="field"><span>Link do app na mensagem</span>
            <input name="appUrl" inputmode="url" spellcheck="false" value="${esc(s.appUrl || auto.currentAppUrl())}" placeholder="https://seu-usuario.github.io/fono-em-dia/" autocomplete="off"></label>
          <p class="hint">Vai no fim da mensagem: um toque abre o app. É preenchido sozinho quando o app é aberto pelo endereço publicado; deixe em branco para não enviar link.</p>
          <p class="hint">Vai para o número em “Seu WhatsApp”, no perfil acima${s.phone ? ` (${esc(s.phone)})` : ' — preencha ele primeiro'}.</p>
          <label class="check"><input type="checkbox" name="autoDaily"${s.autoDaily ? ' checked' : ''}><span>Enviar todo dia de manhã</span></label>
          <div class="btn-row">
            <button class="btn primary">Salvar</button>
            <button type="button" class="btn wa" data-auto-test>${icon('wa', 16)} Enviar teste agora</button>
          </div>
          <p class="hint">${c.email
            ? 'Com a nuvem ligada, dá para o envio sair às 6h30 mesmo com o app fechado — veja “Envio automático” no LEIA-ME.md. Sem isso, a mensagem sai quando você abrir o app pela primeira vez no dia.'
            : 'Enquanto a nuvem estiver desligada, a mensagem sai quando você abrir o app pela primeira vez no dia. Para chegar às 6h30 com o app fechado, ligue a nuvem abaixo e siga “Envio automático” no LEIA-ME.md.'}</p>
        </form>
      </section>

      <section class="card">
        <div class="card-head"><h2>${icon('cloud')} Sincronização na nuvem</h2>
          <span class="chip ${c.email ? 'st-done' : ''}">${c.email ? 'Ligada' : c.configured ? 'Aguardando login' : 'Desligada'}</span></div>
        ${!c.configured ? `
          <p>Hoje os dados ficam <b>só neste aparelho</b> (banco local do navegador, mais robusto que o antigo). Ligando a nuvem, celular e computador ficam iguais e há cópia de segurança automática — grátis, na conta Google dela, com acesso só por login.</p>
          <ol class="steps">
            <li>Crie um projeto gratuito em <b>console.firebase.google.com</b> (plano Spark).</li>
            <li>Ative <b>Authentication → Google</b> e <b>Firestore Database</b>; cole as regras do arquivo <code>firestore.rules</code>.</li>
            <li>Em Configurações do projeto → Seus apps → Web, copie o <code>firebaseConfig</code> e cole abaixo.</li>
          </ol>
          <label class="field"><span>firebaseConfig</span><textarea id="cfg" rows="6" class="mono" placeholder="const firebaseConfig = { apiKey: &quot;…&quot;, authDomain: &quot;…&quot;, projectId: &quot;…&quot;, … }"></textarea></label>
          <div class="btn-row"><button class="btn primary" data-cloud="connect">Ligar sincronização</button></div>
          <p class="hint">O passo a passo completo está no arquivo LEIA-ME.md.</p>`
        : c.email ? `
          <p>Conectada como <b>${esc(c.email)}</b> · projeto <code>${esc(cfg?.projectId)}</code>. Tudo o que você altera é salvo aqui e na nuvem; sem internet, o app continua funcionando e envia depois.</p>
          ${c.error ? `<p class="hint bad-text">Erro: ${esc(c.error)}</p>` : ''}
          <div class="btn-row"><button class="btn ghost" data-cloud="signout">Sair da conta</button></div>`
        : `
          <p>Projeto <code>${esc(cfg?.projectId)}</code> configurado. Entre com a conta Google para começar a sincronizar.</p>
          ${c.error ? `<p class="hint bad-text">Erro: ${esc(c.error)}</p>` : ''}
          <div class="btn-row"><button class="btn primary" data-cloud="signin"${c.ready ? '' : ' disabled'}>${c.ready ? 'Entrar com Google' : 'Conectando…'}</button>
          <button class="btn ghost danger-text" data-cloud="forget">Remover configuração</button></div>`}
      </section>

      <section class="card">
        <div class="card-head"><h2>Cópia de segurança</h2><span class="muted">${counts.p} pacientes · ${counts.s} horários fixos · ${counts.a} atendimentos · ${counts.pl} planos</span></div>
        <p>Baixe um arquivo com tudo de tempos em tempos e guarde no Drive ou no e-mail. Ele restaura o app inteiro em qualquer aparelho.</p>
        ${(() => {
          const ph = store.all('patient').filter(p => p.photo);
          const bytes = ph.reduce((a, p) => a + dataUrlBytes(p.photo), 0);
          return ph.length ? `<p class="hint">${ph.length} foto${ph.length > 1 ? 's' : ''} de paciente ocupando ${fmtBytes(bytes)} (média de ${fmtBytes(bytes / ph.length)} cada).</p>` : '';
        })()}
        <div class="btn-row">
          <button class="btn" data-backup>${icon('download')} Baixar cópia</button>
          <label class="btn ghost">${icon('upload')} Restaurar de um arquivo<input type="file" id="restore" accept=".json,application/json" hidden></label>
        </div>
        <p class="hint">Também aceita o “Livro de Registros” (.json) do app antigo.</p>
        ${legacyCount ? `<div class="note-box"><b>Encontrei ${legacyCount} paciente${legacyCount > 1 ? 's' : ''} do app antigo neste navegador.</b><br>Posso trazer os pacientes e todas as consultas (como sessões realizadas e pagas).
          <div class="btn-row"><button class="btn primary small" data-legacy>Importar agora</button></div></div>` : ''}
      </section>
    </div>`;

  const root = view.firstElementChild;
  let photo = s.photo || '';

  $('#me-photo', view).addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    try { photo = await fileToThumb(f); $('#me-prev', view).innerHTML = `<img src="${photo}" alt="">`; } catch { toast('Não consegui ler essa imagem.', 'bad'); }
  });

  $('#f-auto', view).addEventListener('submit', e => {
    e.preventDefault();
    const f = e.target.elements;
    const key = f.autoKey.value.replace(/\s/g, '');
    const missing = f.autoDaily.checked && (!key ? 'Cole a APIKEY antes de ligar.' : !store.settings().phone ? 'Preencha “Seu WhatsApp” no perfil antes de ligar.' : '');
    store.saveSettings({ autoKey: key, autoNames: f.autoNames.value, autoDaily: f.autoDaily.checked && !missing, appUrl: cleanUrl(f.appUrl.value) });
    if (missing) toast(missing, 'bad');
    else toast(f.autoDaily.checked ? 'Envio diário ligado.' : 'Ajustes do envio salvos.');
  });
  $('[data-auto-test]', view).addEventListener('click', async e => {
    const f = $('#f-auto', view).elements;
    store.saveSettings({ autoKey: f.autoKey.value.replace(/\s/g, ''), autoNames: f.autoNames.value, appUrl: cleanUrl(f.appUrl.value) });
    if (!auto.configured()) return toast('Preencha “Seu WhatsApp” no perfil e a APIKEY.', 'bad');
    const b = e.currentTarget;
    b.disabled = true;
    try {
      await auto.send(previewText(true));
      toast('Teste enviado. Chegou no seu WhatsApp? Se não, confira o número e a APIKEY.');
    } catch { toast('Não consegui falar com o serviço. Verifique a internet.', 'bad'); }
    finally { b.disabled = false; }
  });

  $('#f-profile', view).addEventListener('submit', e => {
    e.preventDefault();
    const f = e.target.elements; // (form.name seria o atributo do <form>)
    const start = Math.max(0, Math.min(23, Number(f.dayStart.value) || 7));
    store.saveSettings({
      name: f.name.value.trim(), crfa: f.crfa.value.trim(), phone: f.phone.value.trim(), photo,
      dayStart: start, dayEnd: Math.max(start + 1, Math.min(24, Number(f.dayEnd.value) || 20)),
      defaultDuration: Number(f.defaultDuration.value) || 40, defaultValue: Number(f.defaultValue.value) || 0,
      chargeMissed: f.chargeMissed.checked,
      tplReminder: f.tplReminder.value.trim() || store.DEFAULT_SETTINGS.tplReminder,
      tplBilling: f.tplBilling.value.trim() || store.DEFAULT_SETTINGS.tplBilling,
    });
    toast('Ajustes salvos.');
  });

  root.addEventListener('change', async e => {
    if (e.target.name === 'theme') {
      const v = e.target.value;
      if (v) { localStorage.setItem('fed_theme', v); document.documentElement.dataset.theme = v; }
      else { localStorage.removeItem('fed_theme'); delete document.documentElement.dataset.theme; }
    }
    if (e.target.id === 'restore') {
      const file = e.target.files[0]; if (!file) return;
      try {
        const data = JSON.parse(await file.text());
        if (Array.isArray(data?.patients)) {
          if (!await confirmDialog(`Este é um Livro de Registros do app antigo com ${data.patients.length} pacientes. Importar para cá?`, { ok: 'Importar' })) return;
          const r = D.importLegacy(data);
          toast(`Importados ${r.patients} pacientes e ${r.sessions} sessões.`);
        } else {
          if (!await confirmDialog('Restaurar esta cópia? Os dados dela são mesclados aos atuais (vale o mais recente de cada item).', { ok: 'Restaurar' })) return;
          toast(`${store.importBackup(data)} itens restaurados.`);
        }
      } catch (err) { toast(err.message || 'Arquivo inválido.', 'bad'); }
    }
  });

  root.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if ('backup' in b.dataset) {
      download(`fono-em-dia-${D.today()}.json`, store.exportBackup());
      toast('Cópia baixada. Guarde em um lugar seguro.');
    } else if ('legacy' in b.dataset) {
      if (!await confirmDialog(`Importar ${legacyCount} pacientes e suas consultas do app antigo? Faça isso uma vez só para não duplicar.`, { ok: 'Importar' })) return;
      const r = D.importLegacy(legacy);
      toast(`Importados ${r.patients} pacientes e ${r.sessions} sessões.`);
    } else if (b.dataset.cloud === 'connect') {
      try {
        const parsed = store.parseCloudConfig($('#cfg', view).value);
        store.saveCloudConfig(parsed);
        b.disabled = true; b.textContent = 'Conectando…';
        await store.connectCloud(parsed);
        toast('Nuvem configurada. Agora entre com o Google.');
        ajustes(view);
      } catch (err) { store.saveCloudConfig(null); b.disabled = false; b.textContent = 'Ligar sincronização'; toast(err.message, 'bad'); }
    } else if (b.dataset.cloud === 'signin') {
      try { await store.cloudSignIn(); toast('Sincronização ligada.'); } catch (err) { toast(err.message, 'bad'); }
    } else if (b.dataset.cloud === 'signout') {
      await store.cloudSignOut(); toast('Você saiu. Os dados continuam neste aparelho.');
    } else if (b.dataset.cloud === 'forget') {
      store.saveCloudConfig(null); location.reload();
    }
  });
}
