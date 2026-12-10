# PulseNOC

Painel web de disponibilidade e incidentes de rede para Desenvolvimento Web — Redes de Computadores, IFPB João Pessoa, turma **2026.2**.

## Funcionalidades

- **Painel:** dispositivos online, sem resposta e alertas abertos; inventário com CRUD, busca e filtros; gráfico SVG das últimas 30 medições.
- **Coletor real na Etapa 1.2:** ICMP (ping) ou conexão TCP em uma porta, rodada padrão de 15 segundos, histórico persistido e atualização da interface a cada 5 segundos enquanto a aba está visível.
- **Alertas:** um incidente automático após 3 falhas consecutivas; recuperação encerra o incidente. O botão **Acompanhar** registra Não verificado, Verificado ou Em tratamento e uma anotação do operador. Há também CRUD de incidentes manuais.
- **Acesso:** cadastro, login, hash bcrypt, JWT e dados separados por usuário.
- **Visual:** tema escuro único com identidade marinho, branco neve e ametista; cores semânticas para gravidade e situação (vermelho, âmbar, azul e verde), acompanhadas de rótulos; CSS local, interface responsiva e JavaScript puro com módulos ESM.
- **Notificações:** mensagens gerais flutuam no canto inferior direito, com fechamento manual e automático. Erros de formulário permanecem junto ao formulário. Incidentes resolvidos têm uma faixa verde e seu rótulo textual.
- **Avisos automáticos:** novos incidentes de indisponibilidade e recuperações geram pop-up enquanto a página acompanha a API. **Ativar som** habilita dois tons curtos somente nesses eventos; **Silenciar** desliga. O histórico inicial não é anunciado novamente.

![Painel PulseNOC com verificações reais de laboratório](preview.png)

Os alvos de laboratório são exemplos, mas **as verificações da 1.2 são reais**. A Etapa 1.1 usa dados e amostras fictícios identificados como simulados.

### O que as métricas significam

- ICMP mede resposta ao ping; TCP mede a abertura de conexão na porta cadastrada, não o funcionamento completo da aplicação.
- Quando o ping do Windows informa “menor que 1 ms”, a interface usa 1 ms como aproximação do limite informado, sem precisão inferior a um milissegundo.
- “Offline” significa que a última verificação não recebeu resposta. Firewall, rota e suspensão de um aparelho também podem causar isso; não prova desligamento físico.
- Disponibilidade é a proporção de sucesso nas últimas 30 amostras, não um SLA mensal.
- Tempo no estado observado conta desde a mudança percebida pelo coletor. **Não é uptime desde o boot.** Lacunas de coleta interrompem essa contagem.
- Falhas não viram latência zero no gráfico. Ausência de amostras aparece como lacuna. São mantidas até 100 medições por dispositivo.
- Esta versão não mede CPU, memória, tráfego, nem descobre automaticamente os equipamentos. O operador cadastra cada alvo uma vez; o servidor coleta depois.

## Equipe

**Pedro Henryque de Oliveira** · Matrícula **20251380020**
Curso Superior de Tecnologia em Redes de Computadores · IFPB, Campus João Pessoa
[GitHub](https://github.com/PedroHenryqueO) · Contato: ppoliveira1704@gmail.com

## Requisitos e instalação

Node.js **22.22 ou superior** e npm. Testado no Windows com **Node 24.22.3 / npm 12.2.3**. Na raiz do projeto:

```powershell
npm.cmd ci
```

No PowerShell, `npm.cmd` evita a execução de `npm.ps1`. Versões fixadas em `package.json` e `package-lock.json`. Os `overrides` corrigem dependências transitivas de configuração do Prisma, mantendo a versão 6.19.0; migrations e testes foram conferidos com essas versões.

O atalho `executar.cmd` também permite iniciar os serviços no Windows com Node.js instalado.

## Etapa 1.1 — front-end com JSON Server

```powershell
npm.cmd run etapa11
```

Alternativa no Windows: `.\executar.cmd etapa11`.

Abra **http://127.0.0.1:3001**. Abre no Painel, sem login. O primeiro início copia `mock/db.example.json` para `mock/db.json`; este arquivo local persiste o CRUD e não entra no Git. Recursos: `/api/devices`, `/api/alerts` e `/api/checks` (amostras simuladas do gráfico). Arquivos antigos são preservados e ganham a coleção `checks` vazia quando necessário.

Esta etapa serve para demonstrar Fetch (GET/POST/PATCH/DELETE), tratamento de erro, componentes DOM, eventos e import/export. Não executa coleta real. O mock não oferece autenticação ou as garantias relacionais do SQLite.

## Etapa 1.2 — aplicação integrada e monitoramento

Preparação inicial:

```powershell
npm.cmd run configurar
npm.cmd run db:generate
npm.cmd run db:migrate
npm.cmd run demo:prepare
```

`configurar` cria `.env` com segredo aleatório e preserva um arquivo existente. As três migrations criam o schema, acrescentam o monitoramento e os campos de acompanhamento, sem apagar registros existentes.

Em um terminal, inicie o serviço local que será monitorado:

```powershell
npm.cmd run demo:service
```

Em outro terminal, inicie a aplicação:

```powershell
npm.cmd run etapa12
```

Alternativas no Windows: `.\executar.cmd servico` e `.\executar.cmd etapa12`.

Abra **http://127.0.0.1:3002**. Conta local de laboratório:

- E-mail: **monitor@pulsenoc.local**
- Senha fictícia: **PulseNOC123!**
- `Web de laboratório`: TCP em **127.0.0.1:4010**.
- `Loopback do notebook`: ICMP em **127.0.0.2**.

A primeira coleta pode levar alguns segundos. Para demonstrar falha, pressione **Ctrl+C somente no terminal do serviço**. Após 3 verificações sem resposta, surge um alerta automático. Inicie o serviço novamente: a próxima resposta resolve o alerta. **Mantenha a API ligada durante essa demonstração.**

`demo:prepare` preserva uma conta existente e não redefine sua senha. Contas novas criadas pela interface começam vazias. O seed antigo `npm.cmd run db:seed` é opcional: cria `demo@pulsenoc.local` com inventário fictício manual, separado da conta de laboratório.

### Operação

No cadastro, escolha **TCP**, porta e IP, ou **ICMP**. O status é calculado pelo servidor. O modo **Manual** mantém o CRUD de inventário. Alvos antigos permanecem manuais até o operador ativar a coleta.

A API coleta mesmo com a aba fechada, enquanto seu processo estiver ativo. Rodadas não se sobrepõem. Limites acadêmicos: 20 dispositivos por conta e 100 alvos automáticos por instância. Ao trocar IP/método/porta, o histórico anterior é limpo e o incidente automático anterior é encerrado. A exclusão do dispositivo também exclui suas medições; alertas vinculados precisam ser excluídos antes.

Em **Alertas → Acompanhar**, é possível salvar uma anotação de até 500 caracteres e indicar o andamento do atendimento. Esse registro pode ser atualizado, inclusive em alertas automáticos. A anotação atual e sua data ficam no banco; não é um histórico de múltiplos comentários. O acompanhamento não altera a gravidade, a mensagem original ou o resultado do coletor. A recuperação mantém a anotação e encerra o incidente automaticamente.

Os avisos com som funcionam na Etapa 1.2, no Painel e em Alertas, com a aba visível e consultando a API. O primeiro carregamento estabelece uma referência sem repetir os incidentes antigos. As consultas seguintes detectam abertura e recuperação; mudanças simultâneas são agrupadas em um aviso. Reconfigurar a coleta não é tratado como recuperação. O áudio usa Web Audio API, sem arquivo ou pacote adicional. É opcional e precisa de um clique em **Ativar som** na página atual; após navegar ou recarregar, ative novamente. Volume/mudo do notebook também precisam permitir ouvir. Não são notificações do sistema operacional: fechar a página interrompe os avisos visuais/sonoros, embora a API continue coletando.

## Variáveis de ambiente

| Variável | Uso |
|---|---|
| `DATABASE_URL` | SQLite local; padrão `file:./dev.db`, relativo ao schema em `backend/prisma/` |
| `JWT_SECRET` | Segredo com ao menos 32 caracteres, nunca publicar |
| `JWT_EXPIRES_IN` | Validade do JWT, padrão `1h` |
| `PORT` / `HOST` | API local em `3002` / `127.0.0.1` |
| `MONITOR_ENABLED` | `false` pausa o agendador |
| `MONITOR_INTERVAL_SECONDS` | Intervalo das rodadas, padrão 15 |
| `MONITOR_FAILURE_THRESHOLD` | Falhas consecutivas para abrir incidente, padrão 3 |
| `MONITOR_PUBLIC_ONLY` | `true` permite somente TCP em IPv4 público, usado na nuvem |
| `TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN` | SQLite remoto; vazios na execução local |

O mock lê opcionalmente `MOCK_PORT` e não depende do `.env`. Local, mock e nuvem têm bancos independentes. JWT fica no `sessionStorage` da aba; Sair remove esse token da aba.

## Estrutura e API

| Arquivo | Responsabilidade |
|---|---|
| `js/api.js` | Fetch, JSON, token e erros HTTP |
| `js/panel.js`, `js/alerts.js`, `js/auth.js` | Eventos, formulários e fluxos das telas |
| `js/components.js`, `js/chart.js` | DOM e SVG criados manualmente |
| `js/notifications.js` | Comparação dos incidentes, pop-ups de queda/recuperação e som opcional |
| `backend/src/routes/`, `controllers/`, `models/` | Caminhos HTTP, coordenação e consultas Prisma |
| `backend/src/middlewares/` | JWT, validação, limite de tentativas e erros |
| `backend/src/services/probes.js` | Ping sem shell e conexão TCP com timeout |
| `backend/src/services/monitor.js` | Agendador, histórico e transição dos alertas |
| `backend/prisma/schema.prisma`, `migrations/` | User → Device → Check/Alert e SQL versionado |
| `scripts/migrate-cloud.js` | Aplica os mesmos SQLs no banco remoto, com controle de checksum |

Rotas públicas: POST `/api/auth/register`, POST `/api/auth/login` e GET `/api/health`.
Rotas protegidas: GET `/api/auth/me`; GET/POST de `/api/devices` e `/api/alerts`; GET/PATCH/DELETE por `/:id`; GET `/api/devices/:id/checks?limit=30`; POST `/api/devices/:id/check`.

PATCH `/api/alerts/:id/follow-up` recebe somente `handlingStatus` (`pending`, `acknowledged` ou `in_progress`) e `operatorNote` (até 500 caracteres). A data é gerada no servidor; token e proprietário são conferidos. Alterar o atendimento não permite forçar a resolução automática.

Respostas: 200/201/204; 400 para entrada inválida, 401 para sessão, 404 para recurso inexistente ou de outra conta, 409 para duplicidade/vínculos e 429 para excesso de tentativas/verificações.

## Hospedagem

A execução validada é local. `render.yaml` e o adaptador libSQL permitem configurar uma implantação opcional com Render e Turso; essa implantação ainda não foi validada. O modo de nuvem verifica somente TCP em IPv4 público e não alcança IPs privados da rede local.

GitHub Pages serve apenas o protótipo estático. A aplicação integrada precisa da API Express em execução.

## Testes

```powershell
npm.cmd run check
npm.cmd run test:api
npm.cmd run test:probes
npm.cmd run test:monitor
npm.cmd run test:cloud
npm.cmd run test:notifications
```

Os testes usam bancos isolados em `.tools/` e portas 3012, 3016 e 3018; não apagam o banco da demonstração. `test:cloud` valida o adaptador libSQL com arquivo local, não uma implantação remota.

**Linux ainda não foi validado.** Usar `npm` no lugar de `npm.cmd`; o atalho `.cmd` é exclusivo do Windows. Ainda precisam ser confirmados no Linux instalação, preparação, migrations, seed, ping, início das duas etapas, testes e navegação.

## Referências

[Especificação do projeto](https://luizchaves.github.io/devlab/courses/dw-cstrc-jp/project/) · [Repositório](https://github.com/PedroHenryqueO/pulsenoc)
