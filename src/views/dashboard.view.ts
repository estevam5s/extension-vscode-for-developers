import * as vscode from "vscode";
import { WebviewManager } from "./webview.manager";
import { AuthService } from "../services/auth.service";
import { ApiService } from "../services/api.service";
import { GitHubService } from "../services/github.service";
import { StorageService } from "../services/storage.service";
import { StudentProject, GitHubRepo } from "../types";
import { logger } from "../utils/logger";

/**
 * DashboardView — main WebviewPanel showing a rich overview:
 * student stats, project status cards, repo activity, AI assistant.
 */
export class DashboardView {
  private static readonly KEY = "ltdHub.dashboard";

  constructor(
    private readonly webviewManager: WebviewManager,
    private readonly authService: AuthService,
    private readonly apiService: ApiService,
    private readonly githubService: GitHubService,
    private readonly storage: StorageService
  ) {}

  async open(): Promise<void> {
    if (!this.authService.isAuthenticated) {
      vscode.window.showWarningMessage("Faça login no LTD Hub primeiro.", "Entrar").then((v) => {
        if (v) vscode.commands.executeCommand("ltdHub.login");
      });
      return;
    }

    const panel = this.webviewManager.getOrCreate(
      DashboardView.KEY,
      "LTD Hub — Dashboard",
      vscode.ViewColumn.One
    );

    panel.webview.html = this._loadingHtml(panel);

    // Load data in parallel
    const [projects, repos] = await Promise.all([
      this.apiService.getProjects(),
      this.githubService.getOrgRepos(20),
    ]);

    this.storage.saveProjects(projects);
    this.storage.saveRepositories(repos);

    panel.webview.html = this._buildHtml(panel, projects, repos);
    this._handleMessages(panel);
  }

  private _handleMessages(panel: vscode.WebviewPanel): void {
    panel.webview.onDidReceiveMessage(async (msg) => {
      switch (msg.type) {
        case "openProject":
          vscode.commands.executeCommand("ltdHub.openProjectDetail", msg.payload);
          break;
        case "openRepo":
          vscode.env.openExternal(vscode.Uri.parse(msg.payload.html_url));
          break;
        case "openAnalytics":
          vscode.commands.executeCommand("ltdHub.openAnalytics", msg.payload);
          break;
        case "submitProject":
          vscode.commands.executeCommand("ltdHub.submitProject");
          break;
        case "aiChat":
          try {
            const response = await this.apiService.chat([{ role: "user", content: msg.payload.message }]);
            panel.webview.postMessage({ type: "aiResponse", payload: { message: response } });
          } catch (e) {
            logger.error("AI chat error", e);
            panel.webview.postMessage({ type: "aiResponse", payload: { message: "Erro ao processar resposta." } });
          }
          break;
        case "refresh":
          await this.open();
          break;
      }
    });
  }

  private _buildHtml(panel: vscode.WebviewPanel, projects: StudentProject[], repos: GitHubRepo[]): string {
    const student = this.authService.student!;

    const totalProjects = projects.length;
    const approved = projects.filter((p) => p.status === "approved").length;
    const pending = projects.filter((p) => p.status === "pending" || p.status === "in_review").length;
    const rejected = projects.filter((p) => p.status === "rejected").length;

    const recentRepos = repos.slice(0, 6);

    const projectCards = projects.length === 0
      ? `<div class="card text-muted" style="text-align:center;padding:32px">
           <p>Nenhum projeto ainda.</p>
           <button class="primary mt-2" onclick="post('submitProject')">+ Submeter Projeto</button>
         </div>`
      : projects.map((p) => {
          const badge = { pending: "yellow", in_review: "blue", approved: "green", rejected: "red" }[p.status];
          const label = { pending: "Pendente", in_review: "Em revisão", approved: "Aprovado", rejected: "Rejeitado" }[p.status];
          return `<div class="card" style="cursor:pointer" onclick="post('openProject', ${JSON.stringify(p)})">
            <div class="flex items-center gap-2" style="justify-content:space-between">
              <span class="text-sm" style="font-weight:600">${p.title}</span>
              <span class="badge ${badge}">${label}</span>
            </div>
            <p class="text-muted mt-1">${(p.description ?? "").slice(0, 80)}${p.description && p.description.length > 80 ? "…" : ""}</p>
            ${p.github_url ? `<a href="${p.github_url}" class="text-sm mt-1" style="display:block" onclick="event.stopPropagation()">🔗 GitHub</a>` : ""}
          </div>`;
        }).join("");

    const repoCards = recentRepos.map((r) => `
      <div class="card" style="cursor:pointer" onclick="post('openRepo', ${JSON.stringify({ html_url: r.html_url })})">
        <div class="flex items-center gap-2" style="justify-content:space-between">
          <span class="text-sm" style="font-weight:600">${r.name}</span>
          ${r.language ? `<span class="badge blue">${r.language}</span>` : ""}
        </div>
        <p class="text-muted mt-1">${(r.description ?? "Sem descrição").slice(0, 60)}</p>
        <div class="flex gap-2 mt-1 text-muted">
          <span>⭐ ${r.stargazers_count}</span>
          <span>🐛 ${r.open_issues_count}</span>
          <span>📅 ${new Date(r.pushed_at).toLocaleDateString("pt-BR")}</span>
        </div>
        <button class="secondary mt-2" style="font-size:11px" onclick="event.stopPropagation();post('openAnalytics', ${JSON.stringify(r)})">Ver Análise</button>
      </div>`).join("");

    const body = /* html */ `
<div style="display:flex;flex-direction:column;height:100vh">

  <!-- Header -->
  <div style="background:var(--bg-panel);border-bottom:1px solid var(--border);padding:12px 20px;display:flex;align-items:center;justify-content:space-between">
    <div class="flex items-center gap-2">
      <span style="font-size:20px">🎓</span>
      <div>
        <div class="text-lg">LTD Hub</div>
        <div class="text-muted text-sm">Olá, ${student.full_name.split(" ")[0]}! — ${student.course || "Aluno LTD"}</div>
      </div>
    </div>
    <div class="flex gap-2">
      <button class="secondary" onclick="post('refresh')">↺ Atualizar</button>
      <button class="secondary" onclick="post('submitProject')">+ Projeto</button>
    </div>
  </div>

  <div class="scrollable p-4" style="flex:1">

    <!-- Stats -->
    <div class="grid-3" style="margin-bottom:16px">
      <div class="card" style="text-align:center">
        <div style="font-size:28px;font-weight:700;color:var(--info)">${totalProjects}</div>
        <div class="text-muted">Total Projetos</div>
      </div>
      <div class="card" style="text-align:center">
        <div style="font-size:28px;font-weight:700;color:var(--success)">${approved}</div>
        <div class="text-muted">Aprovados</div>
      </div>
      <div class="card" style="text-align:center">
        <div style="font-size:28px;font-weight:700;color:var(--warning)">${pending}</div>
        <div class="text-muted">Em revisão</div>
      </div>
    </div>

    <!-- Projects -->
    <div style="margin-bottom:16px">
      <div class="flex items-center gap-2" style="justify-content:space-between;margin-bottom:8px">
        <h3>Meus Projetos</h3>
        <button class="secondary" style="font-size:11px" onclick="post('submitProject')">+ Novo</button>
      </div>
      <div style="display:grid;gap:8px">${projectCards}</div>
    </div>

    <!-- Repos -->
    <div style="margin-bottom:16px">
      <h3 style="margin-bottom:8px">Repositórios LTD (${repos.length})</h3>
      <div class="grid-2">${repoCards}</div>
    </div>

    <!-- AI Assistant -->
    <div class="card">
      <h3 style="margin-bottom:12px">💬 Assistente IA</h3>
      <div id="chat-messages" style="min-height:80px;max-height:200px;overflow-y:auto;margin-bottom:8px;display:flex;flex-direction:column;gap:8px">
        <div class="text-muted text-sm">Olá! Sou o assistente do LTD. Como posso ajudar?</div>
      </div>
      <div class="flex gap-2">
        <input id="chat-input" type="text" placeholder="Faça uma pergunta..." onkeydown="if(event.key==='Enter')sendChat()"/>
        <button class="primary" onclick="sendChat()">Enviar</button>
      </div>
    </div>

  </div>
</div>`;

    const scripts = `
      function sendChat() {
        const input = document.getElementById('chat-input');
        const msgs = document.getElementById('chat-messages');
        const text = input.value.trim();
        if (!text) return;
        msgs.innerHTML += '<div class="flex" style="justify-content:flex-end"><div class="badge blue" style="padding:6px 12px;border-radius:12px;max-width:80%">' + text + '</div></div>';
        msgs.innerHTML += '<div class="text-muted text-sm">⌛ Aguarde...</div>';
        input.value = '';
        msgs.scrollTop = msgs.scrollHeight;
        post('aiChat', { message: text });
      }
      window.addEventListener('message', e => {
        const { type, payload } = e.data;
        if (type === 'aiResponse') {
          const msgs = document.getElementById('chat-messages');
          msgs.lastChild.remove(); // remove "Aguarde..."
          msgs.innerHTML += '<div style="background:var(--bg-widget);border-radius:8px;padding:8px 12px;font-size:12px;max-width:90%">' + payload.message.replace(/\\n/g,'<br>') + '</div>';
          msgs.scrollTop = msgs.scrollHeight;
        }
      });
    `;

    return this.webviewManager.wrapHtml(panel, "LTD Hub Dashboard", body, scripts);
  }

  private _loadingHtml(panel: vscode.WebviewPanel): string {
    const body = `
      <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;gap:16px">
        <span style="font-size:48px">🎓</span>
        <h2>Carregando LTD Hub...</h2>
        <p class="text-muted">Buscando seus projetos e repositórios</p>
      </div>`;
    return this.webviewManager.wrapHtml(panel, "LTD Hub", body);
  }
}
