import * as vscode from "vscode";
import { AuthService } from "../services/auth.service";
import { ApiService } from "../services/api.service";
import { StorageService } from "../services/storage.service";
import { StudentProject } from "../types";
import { logger } from "../utils/logger";

export class ProjectTreeItem extends vscode.TreeItem {
  constructor(
    public readonly project: StudentProject,
    collapsible = vscode.TreeItemCollapsibleState.Collapsed
  ) {
    super(project.title, collapsible);

    const icons: Record<StudentProject["status"], string> = {
      pending: "$(clock)",
      in_review: "$(eye)",
      approved: "$(check)",
      rejected: "$(x)",
    };
    const colors: Record<StudentProject["status"], vscode.ThemeColor> = {
      pending:   new vscode.ThemeColor("charts.yellow"),
      in_review: new vscode.ThemeColor("charts.blue"),
      approved:  new vscode.ThemeColor("charts.green"),
      rejected:  new vscode.ThemeColor("charts.red"),
    };

    const statusLabel: Record<StudentProject["status"], string> = {
      pending:   "Pendente",
      in_review: "Em revisão",
      approved:  "Aprovado",
      rejected:  "Rejeitado",
    };

    this.description = statusLabel[project.status];
    this.tooltip = `${project.title}\n${project.description}\n\nStatus: ${statusLabel[project.status]}${project.feedback ? `\n\nFeedback: ${project.feedback}` : ""}`;
    this.iconPath = new vscode.ThemeIcon("project", colors[project.status]);
    this.contextValue = `project-${project.status}`;
    this.command = {
      command: "ltdHub.openProjectDetail",
      title: "Ver Projeto",
      arguments: [project],
    };
  }
}

class ProjectDetailItem extends vscode.TreeItem {
  constructor(label: string, description: string, icon: string) {
    super(label, vscode.TreeItemCollapsibleState.None);
    this.description = description;
    this.iconPath = new vscode.ThemeIcon(icon);
    this.contextValue = "projectDetailItem";
  }
}

/**
 * ProjectsProvider — TreeDataProvider for "Meus Projetos" view.
 */
export class ProjectsProvider implements vscode.TreeDataProvider<vscode.TreeItem> {
  private readonly _onDidChangeTreeData = new vscode.EventEmitter<vscode.TreeItem | undefined>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  private projects: StudentProject[] = [];
  private loading = false;

  constructor(
    private readonly authService: AuthService,
    private readonly apiService: ApiService,
    private readonly storage: StorageService
  ) {
    authService.onStateChange((state) => {
      if (state === "authenticated") this.load();
      else { this.projects = []; this.refresh(); }
    });

    // Load from cache immediately
    this.projects = this.storage.getProjects();
  }

  refresh(): void {
    this._onDidChangeTreeData.fire(undefined);
  }

  async load(): Promise<void> {
    if (!this.authService.isAuthenticated) return;
    this.loading = true;
    this.refresh();

    try {
      const projects = await this.apiService.getProjects();
      this.projects = projects;
      this.storage.saveProjects(projects);
    } catch (err) {
      logger.error("Failed to load projects", err);
      this.projects = this.storage.getProjects();
    } finally {
      this.loading = false;
      this.refresh();
    }
  }

  getTreeItem(element: vscode.TreeItem): vscode.TreeItem {
    return element;
  }

  getChildren(element?: vscode.TreeItem): vscode.TreeItem[] {
    if (!this.authService.isAuthenticated) {
      return [this._loginPrompt()];
    }

    if (this.loading) {
      return [this._loadingItem()];
    }

    // Root level — list projects
    if (!element) {
      if (this.projects.length === 0) {
        return [this._emptyItem()];
      }
      return this.projects.map((p) => new ProjectTreeItem(p));
    }

    // Children of a project item
    if (element instanceof ProjectTreeItem) {
      const p = element.project;
      const items: ProjectDetailItem[] = [
        new ProjectDetailItem("Descrição", p.description || "—", "note"),
        new ProjectDetailItem(
          "Criado em",
          new Date(p.created_at).toLocaleDateString("pt-BR"),
          "calendar"
        ),
      ];
      if (p.github_url) {
        const item = new ProjectDetailItem("Repositório", p.github_url, "github");
        item.command = {
          command: "vscode.open",
          title: "Abrir no GitHub",
          arguments: [vscode.Uri.parse(p.github_url)],
        };
        items.push(item);
      }
      if (p.feedback) {
        items.push(new ProjectDetailItem("Feedback", p.feedback, "comment"));
      }
      if (p.reviewed_at) {
        items.push(new ProjectDetailItem(
          "Revisado em",
          new Date(p.reviewed_at).toLocaleDateString("pt-BR"),
          "pass"
        ));
      }
      return items;
    }

    return [];
  }

  private _loginPrompt(): vscode.TreeItem {
    const item = new vscode.TreeItem("Entre para ver seus projetos");
    item.iconPath = new vscode.ThemeIcon("account");
    item.command = { command: "ltdHub.login", title: "Entrar" };
    return item;
  }

  private _loadingItem(): vscode.TreeItem {
    const item = new vscode.TreeItem("Carregando projetos...");
    item.iconPath = new vscode.ThemeIcon("loading~spin");
    return item;
  }

  private _emptyItem(): vscode.TreeItem {
    const item = new vscode.TreeItem("Nenhum projeto encontrado");
    item.iconPath = new vscode.ThemeIcon("inbox");
    item.description = "Clique em + para submeter";
    item.command = { command: "ltdHub.submitProject", title: "Submeter Projeto" };
    return item;
  }

  dispose(): void {
    this._onDidChangeTreeData.dispose();
  }
}
