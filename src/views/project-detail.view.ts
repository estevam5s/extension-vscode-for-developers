import * as vscode from "vscode";
import { WebviewManager } from "./webview.manager";
import { ApiService } from "../services/api.service";
import { StudentProject } from "../types";

/**
 * ProjectDetailView — shows full project info with
 * status timeline, feedback, GitHub link, and edit form.
 */
export class ProjectDetailView {
  constructor(
    private readonly webviewManager: WebviewManager,
    private readonly apiService: ApiService
  ) {}

  open(project: StudentProject): void {
    const key = `ltdHub.project.${project.id}`;
    const panel = this.webviewManager.getOrCreate(
      key,
      `📁 ${project.title}`,
      vscode.ViewColumn.Beside
    );
    panel.webview.html = this._build(panel, project);
    this._handleMessages(panel);
  }

  private _handleMessages(panel: vscode.WebviewPanel): void {
    panel.webview.onDidReceiveMessage((msg) => {
      if (msg.type === "openBrowser") {
        vscode.env.openExternal(vscode.Uri.parse(msg.payload));
      }
      if (msg.type === "copyText") {
        vscode.env.clipboard.writeText(msg.payload);
        vscode.window.showInformationMessage("Copiado!");
      }
    });
  }

  private _build(panel: vscode.WebviewPanel, p: StudentProject): string {
    const statusConfig = {
      pending:   { label: "Pendente",   icon: "🕐", cls: "yellow" },
      in_review: { label: "Em revisão", icon: "👁️", cls: "blue"   },
      approved:  { label: "Aprovado",   icon: "✅", cls: "green"  },
      rejected:  { label: "Rejeitado",  icon: "❌", cls: "red"    },
    };
    const s = statusConfig[p.status];

    const timeline = (["pending", "in_review", "approved"] as const).map((step, i) => {
      const stepStatus = { pending: 0, in_review: 1, approved: 2, rejected: -1 };
      const currentIdx = p.status === "rejected" ? 1 : stepStatus[p.status as keyof typeof stepStatus];
      const stepIdx = stepStatus[step];
      const done = currentIdx > stepIdx || (p.status === step);
      const labels = { pending: "Submetido", in_review: "Em Revisão", approved: "Aprovado" };
      return `
        <div class="flex items-center gap-2" style="${i < 2 ? "flex:1" : ""}">
          <div style="width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:13px;
            background:${done ? "var(--success)" : "var(--bg-widget)"};
            border:2px solid ${done ? "var(--success)" : "var(--border)"}">
            ${done ? "✓" : i + 1}
          </div>
          <span class="text-sm" style="color:${done ? "var(--fg)" : "var(--fg-muted)"}">${labels[step]}</span>
          ${i < 2 ? `<div style="flex:1;height:2px;background:${currentIdx > stepIdx ? "var(--success)" : "var(--border)"}"></div>` : ""}
        </div>`;
    }).join("");

    const body = /* html */ `
<div style="height:100vh;display:flex;flex-direction:column">

  <!-- Header -->
  <div style="background:var(--bg-panel);border-bottom:1px solid var(--border);padding:12px 20px">
    <div class="flex items-center gap-2" style="justify-content:space-between">
      <div>
        <div class="text-lg">📁 ${p.title}</div>
        <div class="text-muted text-sm">Criado em ${new Date(p.created_at).toLocaleDateString("pt-BR")}</div>
      </div>
      <span class="badge ${s.cls}" style="font-size:13px;padding:4px 12px">${s.icon} ${s.label}</span>
    </div>
  </div>

  <div class="scrollable p-4" style="flex:1;display:flex;flex-direction:column;gap:12px">

    <!-- Timeline -->
    <div class="card">
      <h3 style="margin-bottom:12px">Progresso</h3>
      <div class="flex items-center" style="gap:0">${timeline}</div>
      ${p.status === "rejected" ? `
        <div style="margin-top:12px;padding:8px 12px;background:var(--error)20;border:1px solid var(--error)40;border-radius:6px;color:var(--error)">
          ❌ Projeto rejeitado
        </div>` : ""}
    </div>

    <!-- Description -->
    <div class="card">
      <h3 style="margin-bottom:8px">Descrição</h3>
      <p style="line-height:1.6">${p.description || "Sem descrição."}</p>
    </div>

    <!-- GitHub -->
    ${p.github_url ? `
    <div class="card">
      <h3 style="margin-bottom:8px">Repositório</h3>
      <div class="flex items-center gap-2">
        <code style="flex:1;padding:6px 10px;background:var(--bg-widget);border-radius:4px;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
          ${p.github_url}
        </code>
        <button class="secondary" onclick="post('copyText', '${p.github_url}')">📋</button>
        <button class="primary" onclick="post('openBrowser', '${p.github_url}')">↗ Abrir</button>
      </div>
    </div>` : ""}

    <!-- Feedback -->
    ${p.feedback ? `
    <div class="card">
      <h3 style="margin-bottom:8px">💬 Feedback do ADM</h3>
      <div style="padding:12px;background:var(--bg-widget);border-radius:6px;border-left:3px solid var(--accent);line-height:1.6">
        ${p.feedback}
      </div>
      ${p.reviewed_at ? `<p class="text-muted mt-2 text-sm">Revisado em ${new Date(p.reviewed_at).toLocaleDateString("pt-BR")}</p>` : ""}
    </div>` : `
    <div class="card">
      <h3 style="margin-bottom:8px">💬 Feedback</h3>
      <p class="text-muted">Aguardando revisão do administrador.</p>
    </div>`}

  </div>
</div>`;

    return this.webviewManager.wrapHtml(panel, p.title, body);
  }
}
