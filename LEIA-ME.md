# Fono em Dia

Agenda, pacientes, financeiro e planejamento terapêutico em um app só.
Sem servidor, sem mensalidade: HTML + JavaScript puro, hospedável no GitHub Pages.

## O que tem

| Tela | Para quê |
|---|---|
| **Hoje** | Atendimentos do dia, o que falta confirmar (realizado / faltou), lembretes de amanhã e resumo do mês |
| **Agenda** | Semana (grade de horários no computador, dia a dia no celular) e mês. Clique num horário vazio para agendar |
| **Pacientes** | Ficha com horários fixos, evolução das sessões, planos terapêuticos e financeiro individual |
| **Financeiro** | Realizado, recebido, a receber e previsto no mês; por paciente; extrato; exporta CSV |
| **Planejamento** | Dentro da ficha do paciente: sintomas → estratégias sugeridas (PBE) → plano editável e relatórios para imprimir |
| **Ajustes** | Perfil, textos das mensagens, sincronização na nuvem, cópia de segurança, importação do app antigo |

### Horário fixo x avulso
- **Horário fixo**: "toda terça às 14:00" (ou a cada 15 dias). Aparece sozinho na agenda até ser encerrado.
  Dá para remarcar ou cancelar **um dia só** sem mexer nos outros; mudar o horário fixo vale de hoje em diante.
- **Avulso**: um atendimento único, numa data.

### WhatsApp
O app monta a mensagem e abre o WhatsApp já com o texto pronto (link oficial `wa.me`) — falta só tocar em enviar:
- **Minha semana**: a lista de atendimentos da semana para o número dela (Ajustes → Seu WhatsApp).
- **Lembrar responsável**: lembrete do atendimento para o WhatsApp do responsável.
- **Resumo do mês**: sessões e valores em aberto para o responsável.

E um envio **automático**, só para ela:
- **Agenda do dia**: todo dia de manhã chega no WhatsApp dela a lista de atendimentos do dia — só horário e paciente,
  sem valores, e no fim o link do app (um toque abre a tela "Hoje"). Dias sem atendimento não geram mensagem.
  Configura em Ajustes → Agenda do dia no WhatsApp. O link é preenchido sozinho na primeira vez que o app é aberto
  pelo endereço publicado (GitHub Pages); dá para editar ou apagar no mesmo lugar.

### Fotos dos pacientes
Toque na foto (ou nas iniciais) na ficha do paciente para tirar ou escolher uma foto. O app recorta no centro e guarda
em 320×320 (WebP): nítida no celular e leve — em geral 5 a 25 KB cada, ou seja, centenas de fotos ocupam poucos MB.
Ajustes → Cópia de segurança mostra quanto as fotos estão ocupando.

## Envio automático da agenda do dia

Usa o **CallMeBot**, serviço gratuito que manda mensagens de WhatsApp **apenas para o próprio número** de quem se cadastrou.

1. Em https://www.callmebot.com/blog/free-api-whatsapp-messages/ pegue o número do bot e salve nos contatos dela.
   (Às vezes a página avisa que o bot está cheio; aí é tentar de novo alguns dias depois.)
2. Do WhatsApp dela, mande para esse contato: `I allow callmebot to send me messages`.
3. O bot responde com a **APIKEY**. No app: Ajustes → preencha "Seu WhatsApp" no perfil → cole a APIKEY →
   **Enviar teste agora** → se chegou, marque **Enviar todo dia de manhã** → Salvar.

Só com isso, a mensagem sai **quando ela abrir o app pela primeira vez no dia** (a partir das 5h).
Para chegar às **6h30 com o app fechado**, ligue a nuvem (seção abaixo) e configure o agendador gratuito do GitHub:

1. Firebase → Configurações do projeto → **Contas de serviço** → Gerar nova chave privada (baixa um `.json`).
2. No repositório do GitHub → Settings → Secrets and variables → Actions → **New repository secret**:
   nome `FIREBASE_SERVICE_ACCOUNT`, valor = o conteúdo inteiro do `.json`. Depois apague o arquivo baixado.
3. Aba **Actions** → "Agenda do dia no WhatsApp" → Run workflow → modo `teste` (mostra o texto sem enviar) e depois `forcar` (envia).
4. Pronto: roda sozinho todo dia às 6h30. Se o envio já saiu (pelo app ou pelo agendador), não repete.

Observações: o GitHub pode atrasar o horário em alguns minutos e pausa agendamentos de repositórios sem nenhuma
atividade por 60 dias (basta reativar na aba Actions). A mensagem passa pelo CallMeBot; se preferir não expor nomes,
escolha "Só o primeiro nome" ou "Só as iniciais" nos Ajustes.

## Rodar no computador

```bash
python -m http.server 5173
```

Abra http://localhost:5173. (Precisa de um servidor local porque o app usa módulos JavaScript.)

## Publicar de graça (GitHub Pages)

1. Crie um repositório no GitHub (ex.: `fono-em-dia`) e envie **todos os arquivos desta pasta**.
2. No repositório: Settings → Pages → Branch `main` / pasta `/ (root)` → Save.
3. Em ~1 minuto fica em `https://SEU-USUARIO.github.io/fono-em-dia/`.
4. No celular: abra o link no Chrome/Safari → menu → **Adicionar à tela inicial**. Vira um app, e abre mesmo sem internet.

## Onde ficam os dados

- **Sempre**: no próprio aparelho (IndexedDB — mais espaço e mais robusto que o localStorage do app antigo).
- **Opcional, recomendado**: sincronização na nuvem com Firebase (grátis), para o celular e o computador
  ficarem iguais e haver cópia automática. Os dados ficam no projeto Firebase **dela**, com acesso só pelo login Google dela.
- **Cópia de segurança manual**: Ajustes → Baixar cópia (arquivo `.json`).

### Ligar a nuvem (uma vez, ~10 minutos)

1. Entre em https://console.firebase.google.com com a conta Google **dela** → Adicionar projeto (plano Spark, gratuito).
2. **Criação → Authentication → Vamos começar → Google → Ativar.**
3. Ainda em Authentication → Configurações → **Domínios autorizados** → adicionar `SEU-USUARIO.github.io`.
4. **Criação → Firestore Database → Criar banco de dados** (modo produção, região `southamerica-east1`).
5. Na aba **Regras**, cole o conteúdo de `firestore.rules` e publique.
6. Engrenagem → Configurações do projeto → Seus apps → **Web (`</>`)** → registrar → copiar o `firebaseConfig`.
7. No app: Ajustes → Sincronização na nuvem → colar → **Ligar sincronização** → **Entrar com Google**.
8. Repita só o passo 7 em cada aparelho. Os dados que já existiam no aparelho sobem sozinhos.

Dados de saúde são dados sensíveis (LGPD): mantenha a conta Google com verificação em duas etapas.

## Trazer os dados do app antigo

- Se o app novo for publicado na mesma conta do GitHub Pages do antigo (`doug8271.github.io`), ele encontra os dados
  sozinho: Ajustes → "Encontrei N pacientes do app antigo" → Importar agora.
- Ou, no app antigo: **Salvar Livro** → no novo: Ajustes → Restaurar de um arquivo.

As consultas antigas entram como sessões realizadas e pagas, com o resumo na evolução.

## Estrutura

```
index.html            casca do app
css/app.css           visual (claro/escuro, celular/computador, impressão)
js/store.js           dados: IndexedDB + sincronização Firebase opcional
js/domain.js          regras: recorrência, atendimentos, financeiro, importação
js/whatsapp.js        textos e links do WhatsApp
js/auto.js            envio automático da agenda do dia (app e agendador)
scripts/              agendador que roda no GitHub Actions
.github/workflows/    horário do agendador (06:30, todo dia)
js/dialogs.js         janelas: paciente, agendamento, atendimento, horário fixo
js/views/*.js         telas
data/*.js             base clínica do planejamento (sintomas, estratégias, objetivos)
sw.js                 funcionamento offline
```

Para editar o conteúdo clínico, mexa só em `data/`. Ao publicar uma versão nova, troque `v1` em `sw.js` (`CACHE`).

## Próximos passos possíveis

- Anexos por paciente (laudos, áudios) e recibos em PDF.
