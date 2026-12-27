<div align="center">
  <img src="media/icon.png" alt="LTD Hub" width="128" height="128" />

# LTD Hub — Extensão VS Code

**Portal oficial do aluno do Laboratório de Tecnologia e Desenvolvimento (LTD)**

[![Versão](https://img.shields.io/badge/versão-1.0.0-7c3aed?style=flat-square)](https://github.com/ltd-estacio/ltd-hub-vscode)
[![VS Code](https://img.shields.io/badge/VS%20Code-^1.85.0-007acc?style=flat-square&logo=visual-studio-code)](https://code.visualstudio.com)
[![Publisher](https://img.shields.io/badge/publisher-ltd--estacio-4ec9b0?style=flat-square)](https://github.com/ltd-estacio)
[![Licença](https://img.shields.io/badge/licença-MIT-green?style=flat-square)](LICENSE)

</div>

---

## Visão Geral

O **LTD Hub** é a extensão oficial para alunos do LTD (Laboratório de Tecnologia e Desenvolvimento). Gerencie seus projetos acadêmicos, acompanhe repositórios da organização `ltd-estacio` no GitHub e visualize gráficos de evolução — tudo sem sair do VS Code.

<div align="center">
  <img src="media/icon.png" alt="LTD Hub Icon" width="64" />
  <br/>
  <em>Ícone visível na Activity Bar lateral do VS Code</em>
</div>

---

## Funcionalidades

| Recurso | Descrição |
|---------|-----------|
| 🔐 **Autenticação segura** | Login com e-mail + API Key via VS Code SecretStorage (criptografado) |
| 📁 **Projetos** | Submeta projetos, acompanhe status e leia feedback dos admins |
| 📊 **Gráficos** | Evolução de commits, PRs, issues, linguagens e contribuidores |
| 🔗 **GitHub** | Repositórios da org `ltd-estacio`: clone, issues, análise |
| 💬 **IA** | Assistente integrado no dashboard para dúvidas e orientações |
| 🔔 **Status bar** | Seu nome na barra inferior com acesso rápido ao dashboard |
| 🔄 **Auto-sync** | Sincronização automática configurável em segundo plano |

---

## Instalação

### Via VS Code Marketplace

1. Abra o VS Code
2. Pressione `Ctrl+Shift+X` (Extensions)
3. Pesquise **"LTD Hub"**
4. Clique em **Install**

### Via linha de comando

```bash
code --install-extension ltd-estacio.ltd-hub
```

### Via arquivo VSIX (local)

```bash
code --install-extension ltd-hub-1.0.0.vsix
```

### Via Marketplace URL

```
vscode:extension/ltd-estacio.ltd-hub
```

---

## Como usar

### 1. Obter credenciais

Acesse o portal do LTD e solicite ao administrador:
- Seu **e-mail** cadastrado no sistema
- Uma **API Key** (formato: `biz_xxxxxxxxxxxxxxxx`)

> Você pode gerar sua API Key em: [bizanalyticsai.com.br/dashboard/api](https://bizanalyticsai.com.br/dashboard/api)

### 2. Autenticar

```
Ctrl+Shift+P → "LTD Hub: Entrar"
```

Insira seu e-mail e API Key quando solicitado. As credenciais são salvas de forma segura no VS Code SecretStorage.

### 3. Usar o painel lateral

Clique no ícone <img src="media/icon.png" alt="LTD" width="16" style="vertical-align:middle"/> na **Activity Bar** (barra lateral) para abrir o painel LTD Hub com três seções:

| Seção | Conteúdo |
|-------|----------|
| **Meu Perfil** | Nome, curso, status, data de ingresso |
| **Meus Projetos** | Lista de projetos com status e feedback |
| **Repositórios LTD** | Todos os repos da organização ltd-estacio |

---

## Comandos disponíveis

Acesse via `Ctrl+Shift+P`:

| Comando | Descrição |
|---------|-----------|
| `LTD Hub: Entrar` | Autenticar com e-mail + API Key |
| `LTD Hub: Sair` | Encerrar sessão |
| `LTD Hub: Abrir Dashboard` | Painel principal com resumo completo |
| `LTD Hub: Sincronizar Tudo` | Atualizar projetos e repositórios |
| `LTD Hub: Submeter Projeto` | Enviar projeto para revisão do admin |
| `LTD Hub: Ver Projeto` | Abrir detalhes e feedback de um projeto |
| `LTD Hub: Ver Análise do Repositório` | Gráficos de evolução do repo |
| `LTD Hub: Clonar Repositório` | Clonar repo via HTTPS ou SSH |
| `LTD Hub: Criar Issue` | Criar issue no repositório selecionado |
| `LTD Hub: Abrir no GitHub` | Abrir repositório no browser |

---

## Configurações

Adicione ao seu `settings.json`:

```json
{
  "ltdHub.apiUrl": "https://bizanalyticsai.com.br/api/v1",
  "ltdHub.githubOrg": "ltd-estacio",
  "ltdHub.autoSync": true,
  "ltdHub.syncIntervalMinutes": 30
}
```

| Configuração | Padrão | Descrição |
|-------------|--------|-----------|
| `ltdHub.apiUrl` | `https://bizanalyticsai.com.br/api/v1` | URL base da API |
| `ltdHub.githubOrg` | `ltd-estacio` | Organização GitHub |
| `ltdHub.autoSync` | `true` | Sincronização automática |
| `ltdHub.syncIntervalMinutes` | `30` | Intervalo de sync (5–1440 min) |

---

## Segurança

- ✅ Credenciais armazenadas no **VS Code SecretStorage** (criptografado pelo SO)
- ✅ Token GitHub lido via variável de ambiente, nunca hardcoded
- ✅ CSP restritiva em todas as WebViews
- ✅ Sessão expira automaticamente após 7 dias

---

## Arquitetura

```
src/
├── extension.ts              # Entry point — activate/deactivate
├── constants.ts              # IDs, chaves de config, URLs
├── types/index.ts            # Interfaces TypeScript
├── services/
│   ├── auth.service.ts       # Sessão + EventEmitter de estado
│   ├── api.service.ts        # BizAnalyticsAI REST API v1
│   ├── github.service.ts     # GitHub API v3 (org: ltd-estacio)
│   └── storage.service.ts    # SecretStorage + globalState
├── providers/
│   ├── profile.provider.ts   # TreeView "Meu Perfil"
│   ├── projects.provider.ts  # TreeView "Meus Projetos"
│   └── repository.provider.ts # TreeView "Repositórios LTD"
├── views/
│   ├── webview.manager.ts    # Factory + CSP + base CSS
│   ├── dashboard.view.ts     # Dashboard principal
│   ├── analytics.view.ts     # Gráficos Chart.js
│   └── project-detail.view.ts # Detalhe do projeto
└── commands/
    ├── auth.commands.ts      # Login / Logout
    └── project.commands.ts   # Projetos + Repos
```

**Padrões aplicados:** Repository, Service Layer, Command, Observer (EventEmitter), Factory, Dependency Injection.

---

## Desenvolvimento local

```bash
# Instalar dependências
cd solucoes/extensions/vscode
npm install

# Compilar (modo desenvolvimento com watch)
npm run watch

# Compilar para produção
npm run package

# Gerar VSIX para distribuição
npx @vscode/vsce package

# Testar no VS Code (pressione F5 no VS Code com a pasta aberta)
```

---

## Links

- 🌐 [Portal LTD](https://bizanalyticsai.com.br)
- 🎓 [Portal do Aluno](https://bizanalyticsai.com.br/alunos)
- 🔑 [Gerar API Key](https://bizanalyticsai.com.br/dashboard/api)
- 📖 [Página da Extensão](https://bizanalyticsai.com.br/solucoes/extensao-vscode)
- ⎇ [Organização GitHub](https://github.com/ltd-estacio)
- 🐛 [Reportar Bug](https://github.com/ltd-estacio/ltd-hub-vscode/issues)

---

<div align="center">
  <img src="media/icon.png" alt="LTD Hub" width="48" />
  <br/>
  <sub>Feito com ❤️ pelo Laboratório de Tecnologia e Desenvolvimento — LTD</sub>
</div>
