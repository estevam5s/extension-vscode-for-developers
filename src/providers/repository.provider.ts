import * as vscode from "vscode";
import { AuthService } from "../services/auth.service";
import { GitHubService } from "../services/github.service";
import { StorageService } from "../services/storage.service";
import { GitHubRepo } from "../types";
import { logger } from "../utils/logger";

export class RepoTreeItem extends vscode.TreeItem {
  constructor(public readonly repo: GitHubRepo) {
    super(repo.name, vscode.TreeItemCollapsibleState.Collapsed);

    const langColor = repo.language
      ? new vscode.ThemeColor("charts.blue")
      : undefined;

    this.description = repo.language ?? "";
    this.tooltip = new vscode.MarkdownString(
      `**${repo.full_name}**\n\n${repo.description ?? "Sem descrição"}\n\n` +
      `- ⭐ ${repo.stargazers_count} stars\n` +
      `- 🍴 ${repo.forks_count} forks\n` +
      `- 🐛 ${repo.open_issues_count} issues abertas\n` +
      `- 📅 Push: ${new Date(repo.pushed_at).toLocaleDateString("pt-BR")}`
    );
    this.iconPath = new vscode.ThemeIcon(
      repo.archived ? "archive" : repo.private ? "lock" : "repo",
      langColor
    );
    this.contextValue = repo.archived ? "repository-archived" : "repository";
  }
}

class RepoDetailItem extends vscode.TreeItem {
  constructor(label: string, description: string, icon: string, command?: vscode.Command) {
    super(label, vscode.TreeItemCollapsibleState.None);
    this.description = description;
    this.iconPath = new vscode.ThemeIcon(icon);
    if (command) this.command = command;
  }
}

/**
 * RepositoryProvider — TreeDataProvider for "Repositórios LTD" view.
 */
export class RepositoryProvider implements vscode.TreeDataProvider<vscode.TreeItem> {
  private readonly _onDidChangeTreeData = new vscode.EventEmitter<vscode.TreeItem | undefined>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  private repos: GitHubRepo[] = [];
  private filteredRepos: GitHubRepo[] = [];
  private loading = false;
  private searchQuery = "";

  constructor(
    private readonly authService: AuthService,
    private readonly githubService: GitHubService,
    private readonly storage: StorageService
  ) {
    authService.onStateChange((state) => {
      if (state === "authenticated") this.load();
      else { this.repos = []; this.filteredRepos = []; this.refresh(); }
    });

    this.repos = this.storage.getRepositories();
    this.filteredRepos = this.repos;
  }

  refresh(): void {
    this._onDidChangeTreeData.fire(undefined);
  }

  setSearch(query: string): void {
    this.searchQuery = query.toLowerCase();
    this.filteredRepos = this.searchQuery
      ? this.repos.filter((r) =>
          r.name.toLowerCase().includes(this.searchQuery) ||
          (r.description ?? "").toLowerCase().includes(this.searchQuery)
        )
      : this.repos;
    this.refresh();
  }

  async load(): Promise<void> {
    if (!this.authService.isAuthenticated) return;
    this.loading = true;
    this.refresh();

    try {
      const repos = await this.githubService.getOrgRepos();
      // Sort: non-archived first, then by push date
      this.repos = repos.sort((a, b) => {
        if (a.archived !== b.archived) return a.archived ? 1 : -1;
        return new Date(b.pushed_at).getTime() - new Date(a.pushed_at).getTime();
      });
      this.filteredRepos = this.repos;
      this.storage.saveRepositories(this.repos);
    } catch (err) {
      logger.error("Failed to load repositories", err);
      this.repos = this.storage.getRepositories();
      this.filteredRepos = this.repos;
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
      const item = new vscode.TreeItem("Entre para ver os repositórios");
      item.iconPath = new vscode.ThemeIcon("account");
      item.command = { command: "ltdHub.login", title: "Entrar" };
      return [item];
    }

    if (this.loading) {
      const item = new vscode.TreeItem("Carregando repositórios...");
      item.iconPath = new vscode.ThemeIcon("loading~spin");
      return [item];
    }

    // Root — list repos
    if (!element) {
      if (this.filteredRepos.length === 0) {
        const empty = new vscode.TreeItem("Nenhum repositório encontrado");
        empty.iconPath = new vscode.ThemeIcon("inbox");
        return [empty];
      }
      return this.filteredRepos.map((r) => new RepoTreeItem(r));
    }

    // Children — repo details
    if (element instanceof RepoTreeItem) {
      const repo = element.repo;
      const openInBrowser: vscode.Command = {
        command: "vscode.open",
        title: "Abrir no GitHub",
        arguments: [vscode.Uri.parse(repo.html_url)],
      };

      const items: RepoDetailItem[] = [
        new RepoDetailItem("Linguagem principal", repo.language ?? "N/A", "symbol-variable"),
        new RepoDetailItem("Branch padrão", repo.default_branch, "git-branch"),
        new RepoDetailItem("⭐ Stars", String(repo.stargazers_count), "star"),
        new RepoDetailItem("🐛 Issues abertas", String(repo.open_issues_count), "issues"),
        new RepoDetailItem(
          "📅 Último push",
          new Date(repo.pushed_at).toLocaleDateString("pt-BR"),
          "clock"
        ),
        new RepoDetailItem("Ver no GitHub", repo.html_url, "link-external", openInBrowser),
      ];

      const analyticsItem = new RepoDetailItem("Ver Análise", "Gráficos de evolução", "graph");
      analyticsItem.command = {
        command: "ltdHub.openAnalytics",
        title: "Ver Análise",
        arguments: [repo],
      };
      items.push(analyticsItem);

      const cloneItem = new RepoDetailItem("Clonar", "Clonar localmente", "repo-clone");
      cloneItem.command = {
        command: "ltdHub.cloneRepo",
        title: "Clonar",
        arguments: [repo],
      };
      items.push(cloneItem);

      return items;
    }

    return [];
  }

  dispose(): void {
    this._onDidChangeTreeData.dispose();
  }
}
