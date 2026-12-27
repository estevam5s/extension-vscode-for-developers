import * as vscode from "vscode";
import { AuthService } from "../services/auth.service";
import { logger } from "../utils/logger";

export class AuthCommands {
  constructor(private readonly authService: AuthService) {}

  registerAll(ctx: vscode.ExtensionContext): vscode.Disposable[] {
    return [
      vscode.commands.registerCommand("ltdHub.login", () => this.login()),
      vscode.commands.registerCommand("ltdHub.logout", () => this.logout()),
    ];
  }

  private async login(): Promise<void> {
    if (this.authService.isAuthenticated) {
      const choice = await vscode.window.showInformationMessage(
        `Você já está autenticado como ${this.authService.student?.full_name}.`,
        "Trocar conta",
        "Cancelar"
      );
      if (choice !== "Trocar conta") return;
      await this.authService.logout();
    }

    const email = await vscode.window.showInputBox({
      title: "LTD Hub — Entrar (1/2)",
      prompt: "Digite seu e-mail cadastrado no LTD",
      placeHolder: "aluno@estacio.br",
      validateInput: (v) => v.includes("@") ? null : "E-mail inválido",
    });
    if (!email) return;

    const apiKey = await vscode.window.showInputBox({
      title: "LTD Hub — Entrar (2/2)",
      prompt: "Digite sua API Key (formato: biz_...)",
      placeHolder: "biz_xxxxxxxxxxxxxxxxxxxx",
      password: true,
      validateInput: (v) => v.startsWith("biz_") ? null : "API Key deve começar com biz_",
    });
    if (!apiKey) return;

    // Open log panel before attempt so user sees real-time output
    logger.show();
    logger.info("=== LOGIN ATTEMPT ===");
    logger.info(`E-mail digitado: ${email}`);
    logger.info(`API Key (últimos 6): ...${apiKey.slice(-6)}`);
    logger.info(`API URL configurada: ${this.authService.getApiBaseUrl()}`);

    await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: "LTD Hub: Autenticando..." },
      async () => {
        const result = await this.authService.login(email, apiKey);

        if (result.success) {
          vscode.window.showInformationMessage(
            `✅ Bem-vindo, ${this.authService.student?.full_name}!`
          );
          logger.info("Login bem-sucedido");
        } else {
          // Show error in notification AND keep log open with full details
          logger.error(`Login falhou: ${result.error}`);
          vscode.window.showErrorMessage(
            `❌ ${result.error}`,
            "Ver Log"
          ).then((action) => {
            if (action === "Ver Log") logger.show();
          });
        }
      }
    );
  }

  private async logout(): Promise<void> {
    const confirm = await vscode.window.showWarningMessage(
      "Deseja realmente sair do LTD Hub?",
      { modal: true },
      "Sair"
    );
    if (confirm !== "Sair") return;
    await this.authService.logout();
    vscode.window.showInformationMessage("Você saiu do LTD Hub.");
  }
}
