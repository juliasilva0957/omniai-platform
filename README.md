# 🤖 OmniAI — Plataforma Inteligente de Automação Empresarial

> Plataforma multiempresa para centralização de comunicações, gerenciamento de atividades e automação de processos utilizando Inteligência Artificial.

## 📌 Sobre o projeto

O **OmniAI** é uma plataforma de automação empresarial desenvolvida para integrar diferentes canais de comunicação, organizar solicitações e otimizar processos internos por meio de Inteligência Artificial.

A proposta é permitir que empresas gerenciem seus colaboradores, acompanhem atividades e automatizem fluxos de trabalho em um ambiente centralizado.

O sistema contará com dois ambientes principais: um **portal administrativo**, destinado às empresas, e um **portal do usuário**, voltado aos colaboradores.

O projeto está em desenvolvimento e faz parte de um processo de aprendizado prático em desenvolvimento backend, banco de dados, integração de sistemas e arquitetura de software.

## 🎯 Objetivos

- Centralizar comunicações empresariais.
- Permitir o cadastro e gerenciamento de empresas e usuários.
- Automatizar tarefas e solicitações internas.
- Integrar WhatsApp, Microsoft Teams e assistentes de IA.
- Disponibilizar dashboards e indicadores gerenciais.
- Notificar colaboradores sobre mensagens e atividades próximas do prazo.
- Registrar execuções e ações para acompanhamento e auditoria.

## 🛠️ Tecnologias

| Tecnologia | Utilização |
|---|---|
| Node.js | Ambiente de execução do backend |
| TypeScript | Linguagem principal do backend |
| Express.js | Desenvolvimento da API REST |
| MySQL | Banco de dados relacional |
| MySQL2 | Comunicação entre Node.js e MySQL |
| dotenv | Gerenciamento de variáveis de ambiente |
| React | Interface web |
| n8n | Automação de workflows (planejado) |
| OpenAI API | Integração de IA (planejado) |
| WhatsApp Cloud API | Recebimento e resposta de textos, com ativação por empresa |
| Microsoft Teams | Comunicação corporativa (planejado) |

## 🏗️ Arquitetura

O backend utiliza uma arquitetura modular, organizada em três camadas principais:

**Routes → Controllers → Services → Database**

- **Routes:** definem os endpoints HTTP.
- **Controllers:** recebem as requisições, validam dados e retornam respostas.
- **Services:** implementam as operações de acesso aos dados.
- **Database:** armazena as informações de forma persistente no MySQL.

Essa separação facilita a manutenção, a organização e a evolução do sistema.

## 📁 Estrutura do projeto

```text
omniai-platform/
├── backend/
│   ├── src/
│   │   ├── config/
│   │   │   └── database.ts
│   │   ├── modules/
│   │   │   ├── users/
│   │   │   │   ├── users.types.ts
│   │   │   │   ├── users.service.ts
│   │   │   │   ├── users.controller.ts
│   │   │   │   └── users.routes.ts
│   │   │   ├── companies/
│   │   │   │   ├── companies.types.ts
│   │   │   │   ├── companies.service.ts
│   │   │   │   ├── companies.controller.ts
│   │   │   │   └── companies.routes.ts
│   │   │   └── conversations/
│   │   │       └── conversations.types.ts
│   │   └── server.ts
│   ├── .env.example
│   ├── package.json
│   └── tsconfig.json
├── frontend/
├── ai-service/
├── automation/
├── database/
├── docs/
└── README.md
```

*Estrutura atual e planejada. Algumas pastas ainda serão preenchidas durante o desenvolvimento. Consulte `backend/.env.example` para configurar o ambiente.*

## 🗄️ Banco de dados

O projeto utiliza MySQL, com o banco `omniai_bd`.

As tabelas atuais são:

| Tabela | Descrição |
|---|---|
| `empresas` | Cadastro das organizações |
| `usuarios` | Usuários vinculados às empresas |
| `canais` | Canais de comunicação |
| `conversas` | Conversas realizadas |
| `mensagens` | Mensagens das conversas |
| `solicitacoes` | Solicitações registradas |
| `aprovacoes` | Aprovações de solicitações |
| `logs_automacoes` | Histórico de execuções |
| `logs_auditoria` | Histórico de ações do sistema |

O painel também utiliza `atividades`, `atividades_responsaveis`, `avisos`, `avisos_destinatarios` e `notificacoes`.

O banco utiliza chaves primárias e estrangeiras para estabelecer relacionamentos entre as entidades.

## 🔗 Endpoints da API

### Usuários

| Método | Endpoint | Descrição |
|---|---|---|
| GET | `/users` | Listar usuários |
| GET | `/users/:id` | Buscar usuário por ID |
| POST | `/users` | Cadastrar usuário |

### Empresas

| Método | Endpoint | Descrição |
|---|---|---|
| GET | `/companies/me` | Consultar a própria empresa |
| PUT | `/companies/me` | Atualizar a própria empresa |

### Verificação

| Método | Endpoint | Descrição |
|---|---|---|
| GET | `/health` | Verificar o funcionamento da API |

O login em `POST /auth/login` e a rota de saúde são públicos. As rotas de usuários e empresas exigem JWT e perfil administrativo.

## 🚀 Como executar o projeto

### Pré-requisitos

- Node.js e npm
- MySQL Server 8.0
- Banco `omniai_bd` criado
- Git

### 1. Clonar o repositório

```bash
git clone URL_DO_REPOSITORIO
cd omniai-platform/backend
```

Substitua `URL_DO_REPOSITORIO` pelo endereço real do projeto no GitHub.

### 2. Instalar as dependências

```bash
npm install
```

### 3. Configurar o ambiente

Em desenvolvimento, use o MySQL 8 local com o esquema do OmniAI atualizado até a migração 003. Copie `backend/.env.example` para `backend/.env` e preencha os dados locais de administração para a preparação inicial. Dentro de `backend`, execute `npm run setup:local`. O script aplica as migrações 004 a 006, cria contas MySQL locais distintas e gera os arquivos ignorados pelo Git. Para executar a preparação, a conta local deve poder criar tabelas, usuários e conceder as permissões necessárias.

- `.env.app` guarda a conta da API e chaves aleatórias independentes para JWT e MFA. A aplicação local prioriza esse arquivo. Preserve a chave de MFA em um cofre seguro. Perdê-la impede a leitura dos fatores existentes.
- `.env.test` contém uma conta para consultar a estrutura das tabelas e administrar apenas bancos de testes com o prefixo `omnia_test_`. Reserve esse prefixo para dados descartáveis.
- `.env.mysql-public.pem` contém a chave pública do servidor MySQL local. Confirme a identidade do servidor antes de substituir essa chave.

Em produção, aplique as migrações 004 a 006 em ordem com uma identidade de migração. Configure as variáveis no ambiente do processo. A API aceita segredos montados por `MFA_KEY_FILE`, `JWT_SECRET_FILE` e `DB_PASSWORD_FILE`. Gere duas chaves independentes com `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`, uma por execução. O MySQL de produção deve usar TLS com certificado confiável.

Use `CORS_ORIGINS` para listar as origens permitidas, separadas por vírgulas e sem barra final. Em desenvolvimento, o padrão é `http://localhost:5173`. Em produção, defina `NODE_ENV=production`, origens HTTPS explícitas e uma conta MySQL própria da aplicação com privilégios mínimos.

**Nunca publique o arquivo `.env` com credenciais reais.**

### 4. Iniciar o servidor

```bash
npm run dev
```

A API estará disponível em:

```text
http://localhost:3333
```

Para verificar seu funcionamento:

```text
http://localhost:3333/health
```

## Testes de integração com MySQL

Na raiz do projeto, execute `npm --prefix backend run test:integration` para compilar o backend e testar os módulos implementados. Para executar apenas os fluxos do colaborador, use `npm --prefix backend run test:workspace`.

A suíte requer um MySQL local com o esquema atualizado e as variáveis de conexão configuradas em `backend/.env.test`. A conta precisa consultar a estrutura das tabelas e criar, alterar e remover bancos de teste. Cada arquivo usa um banco exclusivo com prefixo `omnia_test_`, dados fictícios e uma chave JWT gerada para a execução. A suíte copia somente as definições das tabelas e remove os bancos de teste ao terminar. Uma interrupção forçada do processo pode impedir a limpeza.

Os testes iniciam a aplicação Express em uma porta local livre. Eles verificam persistência por outra conexão, isolamento por empresa e usuário, permissões, sessões, auditoria, concorrência e reversão de transações. O provisionamento é testado diretamente pelo serviço interno.

Execute `npm --prefix frontend run test:account` na raiz com Chrome e as dependências de ambos os projetos instaladas para testar o fluxo de conta com a API e o MySQL descartável. Use `npm --prefix frontend run test:workspace` para testar os painéis com respostas simuladas.

## Segurança da conta

No menu **Segurança**, consulte os dispositivos, encerre sessões ou configure um aplicativo autenticador. O administrador precisa concluir o cadastro do segundo fator antes de acessar o painel. Em desenvolvimento é possível definir `REQUIRE_ADMIN_MFA=false`. Em produção a exigência é permanente. A ativação encerra as outras sessões e exibe oito códigos de reserva de uso único. Para substituir o autenticador, desative o anterior com senha e código válido ou de reserva e configure o novo.

A **chave de recuperação da senha** é separada dos códigos de MFA. Gere-a antes de precisar, guarde-a em segurança e use-a com o email em **Esqueci minha senha**. Ela expira em 90 dias e perde validade após uso, substituição ou mudança da versão das credenciais. A recuperação encerra as sessões e preserva o segundo fator. Sem chave, solicite a redefinição administrativa de senha. Perder o autenticador e todos os códigos requer atendimento com verificação de identidade. Não há desativação pública do MFA.

Senhas novas exigem pelo menos 15 caracteres, até 72 bytes e rejeitam padrões triviais. O prazo da sessão é de uma hora. Cada requisição protegida verifica a sessão, a empresa e a versão das credenciais.

## 🖥️ Funcionalidades planejadas

### Portal da empresa

O ambiente administrativo permitirá:

- Cadastro e gerenciamento de colaboradores.
- Controle de permissões.
- Dashboard com indicadores.
- Acompanhamento de atividades e solicitações.
- Gerenciamento de automações.
- Visualização de históricos e relatórios.

### Portal do usuário

O ambiente do colaborador permitirá:

- Login individual.
- Visualização de mensagens recentes.
- Acompanhamento de atividades atribuídas.
- Avisos sobre prazos próximos.
- Consulta de solicitações.
- Interação com assistentes de IA.

### Inteligência Artificial e automação

A plataforma também deverá permitir:

- Atendimento automatizado.
- Interpretação e classificação de solicitações.
- Integração com canais de comunicação.
- Execução de workflows pelo n8n.
- Encaminhamento de tarefas.
- Fluxos de aprovação com supervisão humana.

## 🔐 Segurança

O login valida email e senha com Zod. Os tokens HS256 têm duração de uma hora, emissor `omniai-api` e destinatário `omniai-web`. Tokens anteriores à inclusão desses campos exigem novo login. A API consulta o vínculo, o perfil e a versão da sessão no MySQL em cada requisição autenticada.

Os limites padrão são 300 requisições por minuto por IP e, no login, 30 falhas por IP e 10 por email normalizado em 15 minutos. Respostas 429 incluem `Retry-After`. Os contadores ficam na memória do processo. Antes de usar várias instâncias, adote armazenamento compartilhado e valide a configuração do proxy de confiança.

Execute `npm --prefix backend run test:security` na raiz para verificar as proteções HTTP sem acessar o banco. A rotina do GitHub Actions também verifica o build, o lint do frontend e os fluxos simulados no Chrome. Execute a suíte MySQL separadamente em ambiente local.

## 📈 Roadmap

- [x] Configuração inicial do backend.
- [x] API REST com Express e TypeScript.
- [x] Integração com MySQL.
- [x] Cadastro e consulta de usuários.
- [x] Estrutura inicial de empresas.
- [x] Cadastro e consulta de empresas.
- [x] Relacionamento entre empresas e usuários no banco.
- [ ] Cadastro de usuários vinculados à empresa pela API.
- [ ] Autenticação e autorização.
- [ ] Gerenciamento administrativo de colaboradores.
- [ ] Módulo de atividades e prazos.
- [ ] Sistema de avisos e notificações.
- [ ] Dashboard administrativo.
- [ ] Frontend com React.
- [ ] Integração com Inteligência Artificial.
- [ ] Integração com WhatsApp.
- [ ] Integração com Microsoft Teams.
- [ ] Workflows automatizados com n8n.
- [ ] Testes automatizados e documentação da API.
- [ ] Deploy da aplicação.

## 📚 Aprendizados

Durante o desenvolvimento do OmniAI, estão sendo aplicados conceitos de:

- Desenvolvimento de APIs REST.
- Programação assíncrona com `async/await`.
- TypeScript e tipagem estática.
- Arquitetura modular.
- SQL e modelagem relacional.
- Tratamento de erros HTTP.
- Integração entre backend e banco de dados.
- Versionamento com Git e GitHub.

## 📌 Status

**Em desenvolvimento — MVP**

O foco atual é a construção da arquitetura multiempresa, incluindo gerenciamento de usuários, autenticação e permissões.

---

Desenvolvido como projeto de estudo e portfólio em Engenharia de Software, Backend e Inteligência Artificial.
## Sprint 8 — Central de mensagens e WhatsApp

Acesse **Mensagens** em `/dashboard/messages`. A central atende administradores e colaboradores. Cada conta vê apenas as conversas das quais participa. O administrador pode criar e desativar canais, mas não ganha acesso a conversas privadas de terceiros.

### Preparação

1. Execute `npm ci` em cada diretório, backend e frontend. Use MySQL 8 e execute `npm run setup:local` no backend com a base local atualizada até 003. O script prepara as permissões e pode ser repetido.
2. A migração 005 exige as tabelas originais de canais, conversas e mensagens. Se houver registros antigos sem empresa, o script interrompe a migração. Faça backup e mapeie a empresa, o remetente e os participantes antes de retomar. Evite executar DDL manualmente em uma base com dados legados. A 006 acrescenta configuração por empresa e estados de entrega.
3. Execute `npm run dev` em cada diretório. Mantenha a origem do frontend em `CORS_ORIGINS`. O proxy da API deve encaminhar o upgrade WebSocket no caminho `/socket.io/`, sob o mesmo prefixo de `VITE_API_URL`.
4. Entre com dois usuários ativos da mesma empresa. Crie uma conversa pelo botão **Nova conversa**, envie uma mensagem e abra a notificação na segunda sessão. Verifique a confirmação de leitura, o arquivamento individual e o envio para grupos.

### API autenticada

| Rota | Uso |
| --- | --- |
| GET /contacts | Colegas ativos da mesma empresa |
| GET e POST /channels, GET /channels/:id, PATCH /channels/:id/status | Consulta e gestão de canais |
| GET e POST /conversations, GET /conversations/:id | Listar, criar ou reutilizar conversa direta por canal |
| GET /conversations/unread-count | Total de mensagens pendentes, inclusive arquivadas |
| PATCH /conversations/:id/read | Leitura até `throughId`, ou todas se omitido |
| PATCH /conversations/:id/archive e /mute | Preferências pessoais com `enabled` booleano |
| GET e POST /conversations/:id/participants, DELETE /conversations/:id/participants/:userId | Participação e saída |
| GET e POST /conversations/:id/messages | Histórico e envio de texto com `clientId` UUID e `text` de até 4.000 caracteres |
| GET /messages/:id e /messages/search?q= | Detalhe e pesquisa por conteúdo visível |
| GET e PUT /integrations/whatsapp | Configuração administrativa com `phoneId` e `token`. A consulta omite o segredo |

Para uma conversa direta, envie `channelId` e um array `participants` com o ID do colega. Para grupos inclua `title` e até 99 colegas. Quem entra ou retorna só vê as mensagens posteriores à entrada. O histórico e a pesquisa aceitam `before` e `limit` de 1 a 100. Reutilize o UUID ao repetir uma tentativa de envio sem confirmação.

As ações são persistidas em transação antes de emitir `sync`. O Socket.IO usa o JWT em `auth.token`, salas por empresa e usuário, presença e indicador de digitação. O conteúdo é consultado pela API. A sessão é revalidada a cada cinco segundos e antes de sinalizar digitação. A reconexão atualiza a lista e o histórico. Silenciar suprime as novas notificações, sem perder mensagens. Marcar um alerta como lido não marca o chat automaticamente.

### Ativação do WhatsApp Business

1. No [Meta for Developers](https://developers.facebook.com/apps/), configure o produto WhatsApp, associe a conta comercial e o número de teste, autorize o destinatário de teste e obtenha o ID do número e um token com acesso de gerenciamento e envio. Consulte a [coleção oficial da Cloud API](https://www.postman.com/meta/whatsapp-business-platform/documentation/wlk6lh4/whatsapp-cloud-api).
2. No ambiente do backend ou em `.env.app` local, defina `WHATSAPP_GRAPH_VERSION` na versão habilitada no aplicativo, `WHATSAPP_APP_SECRET` com o segredo do aplicativo, `WHATSAPP_VERIFY_TOKEN` com um valor aleatório exclusivo de pelo menos 24 caracteres e `WHATSAPP_KEY` com 32 bytes aleatórios em hexadecimal. Os três segredos aceitam o sufixo `_FILE`. Preserve a chave de criptografia em cofre separado do banco. Reinicie o backend. Não envie segredos pelo chat ou pelo Git.
3. Em **Mensagens → Gerenciar canais**, o administrador informa o ID e o token. A API consulta a Meta para validar o vínculo e guarda o token cifrado com AES-256-GCM, associado à empresa e ao número. Repita o formulário para renovar o token. O primeiro administrador que conecta o número fica responsável pelas conversas externas.
4. Publique o endpoint HTTPS `/webhooks/whatsapp`. Configure a verificação GET com o mesmo token de verificação e assine o campo `messages` da conta comercial. O POST exige assinatura HMAC-SHA256 do corpo original em `X-Hub-Signature-256`. Preserve o corpo no proxy e oculte tokens, parâmetros de verificação e conteúdo nos logs.
5. Envie um texto a partir do telefone autorizado, confira o recebimento único na empresa correta, responda na central e confira os estados no aparelho e no histórico. Faça essa homologação antes da ativação real.

A integração atende texto de entrada e respostas livres dentro de 24 horas da última mensagem recebida. Suporta um número por empresa e um aplicativo Meta no servidor. Mídia, campanhas, modelos e transferência de atendimento ficam fora deste fluxo. Canais inativos, números desconhecidos e responsáveis inativos não recebem novos eventos na central. Verifique o responsável antes de desativar a conta. Eventos repetidos são deduplicados. Uma resposta HTTP de aceitação não confirma entrega. Em caso de envio incerto, confira os eventos da Meta antes de tentar outro envio. Uma interrupção entre a gravação e o envio pode deixar o registro pendente. Não há fila durável de reenvio automático.

### Verificação e operação

- Backend — `npm run test:integration` e `npm run test:security`. A suíte cria esquemas MySQL descartáveis, abre conexões HTTP e Socket.IO e simula apenas o serviço da Meta no fluxo externo.
- Frontend — `npm run build`, `npm run lint`, `npm run test:messaging`, `npm run test:notifications`, `npm run test:workspace` e `npm run test:account`. Use Chrome instalado e execute as suítes de navegador em sequência.
- A presença e as salas são locais a um processo. Antes de escalar, adote um adaptador compartilhado, valide os limites do proxy, teste carga e revise retenção, acesso aos backups e rotação de segredos. As escritas de chat são serializadas por empresa. Os testes locais não substituem uma auditoria de segurança ou a homologação com a Meta.
