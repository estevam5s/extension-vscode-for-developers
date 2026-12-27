import * as vscode from "vscode";
import { AuthService } from "../services/auth.service";
import { ApiService } from "../services/api.service";
import { GitHubService } from "../services/github.service";
import { ProjectDetailView } from "../views/project-detail.view";
import { AnalyticsView } from "../views/analytics.view";
import { ProjectsProvider } from "../providers/projects.provider";
import { RepositoryProvider } from "../providers/repository.provider";
import { StudentProject, GitHubRepo } from "../types";
import { GITHUB_ORG } from "../constants";

/**
 * ProjectCommands — project & repository actions.
 */
export class ProjectCommands {
  constructor(
    private readonly authService: AuthService,
    private readonly apiService: ApiService,
    private readonly githubService: GitHubService,
    private readonly projectDetail: ProjectDetailView,
    private readonly analyticsView: AnalyticsView,
    private readonly projectsProvider: ProjectsProvider,
    private readonly repoProvider: RepositoryProvider
  ) {}

  registerAll(): vscode.Disposable[] {
    return [
      vscode.commands.registerCommand("ltdHub.openProjectDetail", (project: StudentProject) =>
        this.projectDetail.open(project)
      ),

      vscode.commands.registerCommand("ltdHub.openAnalytics", (repo: GitHubRepo) =>
        this.analyticsView.open(repo)
      ),

      vscode.commands.registerCommand("ltdHub.refreshProjects", () => this.projectsProvider.load()),

      vscode.commands.registerCommand("ltdHub.refreshRepositories", () => this.repoProvider.load()),

      vscode.commands.registerCommand("ltdHub.submitProject", () => this.submitProject()),

      vscode.commands.registerCommand("ltdHub.cloneRepo", (repo: GitHubRepo) => this.cloneRepo(repo)),

      vscode.commands.registerCommand("ltdHub.openInBrowser", (repo: GitHubRepo) =>
        vscode.env.openExternal(vscode.Uri.parse(repo.html_url))
      ),

      vscode.commands.registerCommand("ltdHub.createIssue", (repo: GitHubRepo) =>
        this.createIssue(repo)
      ),
    ];
  }

  private async submitProject(): Promise<void> {
    if (!this.authService.isAuthenticated) {
      vscode.window.showWarningMessage("Faça login primeiro.", "Entrar").then((v) => {
        if (v) vscode.commands.executeCommand("ltdHub.login");
      });
      return;
    }

    const title = await vscode.window.showInputBox({
      title: "Submeter Projeto (1/3)",
      prompt: "Título do projeto",
      placeHolder: "Ex: Sistema de Gestão de Estoque",
      validateInput: (v) => v.trim().length >= 5 ? null : "Mínimo 5 caracteres",
    });
    if (!title) return;

    const description = await vscode.window.showInputBox({
      title: "Submeter Projeto (2/3)",
      prompt: "Descrição do projeto",
      placeHolder: "Descreva o objetivo e tecnologias usadas...",
      validateInput: (v) => v.trim().length >= 20 ? null : "Mínimo 20 caracteres",
    });
    if (!description) return;

    const github_url = await vscode.window.showInputBox({
      title: "Submeter Projeto (3/3)",
      prompt: "URL do repositório GitHub (opcional)",
      placeHolder: "https://github.com/ltd-estacio/meu-projeto",
      validateInput: (v) => {
        if (!v) return null;
        try { new URL(v); return null; } catch { return "URL inválida"; }
      },
    });

    await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: "Submetendo projeto..." },
      async () => {
        const result = await this.apiService.submitProject({
          title: title.trim(),
          description: description.trim(),
          github_url: github_url?.trim() || undefined,
        });
        if (result) {
          vscode.window.showInformationMessage(`✅ Projeto "${result.title}" submetido com sucesso!`);
          await this.projectsProvider.load();
        } else {
          vscode.window.showErrorMessage("❌ Falha ao submeter projeto. Tente novamente.");
        }
      }
    );
  }

  private async cloneRepo(repo: GitHubRepo): Promise<void> {
    const choice = await vscode.window.showQuickPick(
      ["HTTPS", "SSH"],
      { title: `Clonar ${repo.name}`, placeHolder: "Escolha o protocolo" }
    );
    if (!choice) return;

    const url = choice === "SSH" ? repo.ssh_url : repo.clone_url;
    await vscode.env.clipboard.writeText(url);
    const open = await vscode.window.showInformationMessage(
      `📋 URL copiada: ${url}`,
      "Clonar aqui"
    );
    if (open === "Clonar aqui") {
      await vscode.commands.executeCommand("git.clone", url);
    }
  }

  private async createIssue(repo: GitHubRepo): Promise<void> {
    const title = await vscode.window.showInputBox({
      title: `Criar Issue — ${repo.name} (1/2)`,
      prompt: "Título da issue",
      placeHolder: "Ex: Bug na autenticação",
      validateInput: (v) => v.trim().length >= 5 ? null : "Mínimo 5 caracteres",
    });
    if (!title) return;

    const body = await vscode.window.showInputBox({
      title: `Criar Issue — ${repo.name} (2/2)`,
      prompt: "Descrição detalhada",
      placeHolder: "Descreva o problema ou melhoria...",
    });
    if (!body) return;

    const labelOptions = ["bug", "enhancement", "question", "documentation", "help wanted"];
    const selectedLabels = await vscode.window.showQuickPick(labelOptions, {
      title: "Labels (opcional)",
      canPickMany: true,
      placeHolder: "Selecione labels",
    });

    await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: "Criando issue no GitHub..." },
      async () => {
        const issue = await this.githubService.createIssue(
          repo.name,
          title.trim(),
          body,
          selectedLabels ?? []
        );
        if (issue) {
          const open = await vscode.window.showInformationMessage(
            `✅ Issue #${issue.number} criada!`,
            "Abrir no GitHub"
          );
          if (open) vscode.env.openExternal(vscode.Uri.parse(issue.html_url));
        } else {
          vscode.window.showErrorMessage("❌ Falha ao criar issue. Verifique seu token GitHub.");
        }
      }
    );
  }
}
