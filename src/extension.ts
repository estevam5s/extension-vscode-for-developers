import * as vscode from "vscode";
import { StorageService } from "./services/storage.service";
import { ApiService } from "./services/api.service";
import { GitHubService } from "./services/github.service";
import { AuthService } from "./services/auth.service";
import { ProfileProvider } from "./providers/profile.provider";
import { ProjectsProvider } from "./providers/projects.provider";
import { RepositoryProvider } from "./providers/repository.provider";
import { WebviewManager } from "./views/webview.manager";
import { DashboardView } from "./views/dashboard.view";
import { AnalyticsView } from "./views/analytics.view";
import { ProjectDetailView } from "./views/project-detail.view";
import { AuthCommands } from "./commands/auth.commands";
import { ProjectCommands } from "./commands/project.commands";
import { logger } from "./utils/logger";
import {
  CONFIG_KEYS,
  DEFAULT_API_URL,
  GITHUB_ORG,
  SYNC_INTERVAL_MS,
  STATUS_BAR_PRIORITY,
} from "./constants";

// ─── Extension Entry Point ──────────────────────────────────────────────────

export async function activate(ctx: vscode.ExtensionContext): Promise<void> {
  logger.info("LTD Hub activating...");

  // ── Configuration ──────────────────────────────────────────────────────────
  const config = vscode.workspace.getConfiguration();
  const apiUrl = config.get<string>(CONFIG_KEYS.API_URL, DEFAULT_API_URL);
  const githubOrg = config.get<string>(CONFIG_KEYS.GITHUB_ORG, GITHUB_ORG);
  const githubToken = process.env.GITHUB_TOKEN ?? "";
  const autoSync = config.get<boolean>(CONFIG_KEYS.AUTO_SYNC, true);
  const syncInterval = config.get<number>(CONFIG_KEYS.SYNC_INTERVAL, 30);

  // ── Services ──────────────────────────────────────────────────────────────
  const storage = new StorageService(ctx.secrets, ctx.globalState);
  const apiService = new ApiService("", apiUrl);
  const githubService = new GitHubService(githubToken, githubOrg);
  const authService = new AuthService(storage, apiService);

  // ── Views ─────────────────────────────────────────────────────────────────
  const webviewManager = new WebviewManager(ctx.extensionUri);
  const dashboardView = new DashboardView(webviewManager, authService, apiService, githubService, storage);
  const analyticsView = new AnalyticsView(webviewManager, githubService);
  const projectDetailView = new ProjectDetailView(webviewManager, apiService);

  // ── Tree Providers ─────────────────────────────────────────────────────────
  const profileProvider = new ProfileProvider(authService);
  const projectsProvider = new ProjectsProvider(authService, apiService, storage);
  const repoProvider = new RepositoryProvider(authService, githubService, storage);

  vscode.window.registerTreeDataProvider("ltd.profile", profileProvider);
  vscode.window.registerTreeDataProvider("ltd.projects", projectsProvider);
  vscode.window.registerTreeDataProvider("ltd.repositories", repoProvider);

  // ── Commands ───────────────────────────────────────────────────────────────
  const authCommands = new AuthCommands(authService);
  const projectCommands = new ProjectCommands(
    authService, apiService, githubService,
    projectDetailView, analyticsView,
    projectsProvider, repoProvider
  );

  const openDashboardCmd = vscode.commands.registerCommand(
    "ltdHub.openDashboard",
    () => dashboardView.open()
  );

  const syncAllCmd = vscode.commands.registerCommand("ltdHub.syncAll", async () => {
    if (!authService.isAuthenticated) {
      vscode.window.showWarningMessage("Faça login primeiro.");
      return;
    }
    await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Window, title: "LTD Hub: Sincronizando..." },
      async () => {
        await Promise.all([projectsProvider.load(), repoProvider.load()]);
        storage.saveLastSync(new Date());
        statusBar.text = "$(check) LTD Hub — Sincronizado";
        setTimeout(() => updateStatusBar(), 3000);
      }
    );
  });

  ctx.subscriptions.push(
    ...authCommands.registerAll(ctx),
    ...projectCommands.registerAll(),
    openDashboardCmd,
    syncAllCmd
  );

  // ── Status Bar ─────────────────────────────────────────────────────────────
  const statusBar = vscode.window.createStatusBarItem(
    vscode.StatusBarAlignment.Left,
    STATUS_BAR_PRIORITY
  );
  ctx.subscriptions.push(statusBar);

  function updateStatusBar(): void {
    if (authService.isAuthenticated) {
      const student = authService.student!;
      statusBar.text = `$(graduation-cap) ${student.full_name.split(" ")[0]} — LTD`;
      statusBar.tooltip = `LTD Hub — ${student.course}\nClique para abrir o Dashboard`;
      statusBar.command = "ltdHub.openDashboard";
      statusBar.backgroundColor = undefined;
    } else if (authService.state === "checking") {
      statusBar.text = "$(loading~spin) LTD Hub";
      statusBar.tooltip = "Verificando sessão...";
      statusBar.command = undefined;
    } else {
      statusBar.text = "$(account) LTD Hub — Entrar";
      statusBar.tooltip = "Clique para entrar no LTD Hub";
      statusBar.command = "ltdHub.login";
    }
    statusBar.show();
  }

  authService.onStateChange((state) => {
    updateStatusBar();
    if (state === "authenticated" && autoSync) {
      projectsProvider.load();
      repoProvider.load();
    }
  });

  // ── Auto-sync timer ────────────────────────────────────────────────────────
  if (autoSync) {
    const intervalMs = Math.max(syncInterval, 5) * 60 * 1000;
    const timer = setInterval(async () => {
      if (authService.isAuthenticated) {
        await Promise.all([projectsProvider.load(), repoProvider.load()]);
        storage.saveLastSync(new Date());
        logger.info("Auto-sync completed");
      }
    }, intervalMs);
    ctx.subscriptions.push({ dispose: () => clearInterval(timer) });
  }

  // ── Dispose ────────────────────────────────────────────────────────────────
  ctx.subscriptions.push(
    { dispose: () => webviewManager.disposeAll() },
    { dispose: () => authService.dispose() },
    { dispose: () => profileProvider.dispose() },
    { dispose: () => projectsProvider.dispose() },
    { dispose: () => repoProvider.dispose() },
    { dispose: () => logger.dispose() },
  );

  // ── Initialize session ────────────────────────────────────────────────────
  updateStatusBar();
  await authService.initialize();

  // Show welcome on first install
  const isFirstInstall = !ctx.globalState.get("ltd.installed");
  if (isFirstInstall) {
    ctx.globalState.update("ltd.installed", true);
    const action = await vscode.window.showInformationMessage(
      "🎓 LTD Hub instalado! Entre com suas credenciais para começar.",
      "Entrar agora",
      "Mais tarde"
    );
    if (action === "Entrar agora") {
      vscode.commands.executeCommand("ltdHub.login");
    }
  }

  logger.info("LTD Hub activated successfully");
}

export function deactivate(): void {
  logger.info("LTD Hub deactivated");
}
