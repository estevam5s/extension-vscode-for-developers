import * as vscode from "vscode";
import { AuthService } from "../services/auth.service";
import { Student } from "../types";

class ProfileTreeItem extends vscode.TreeItem {
  constructor(
    label: string,
    description: string,
    icon: vscode.ThemeIcon | string,
    collapsible = vscode.TreeItemCollapsibleState.None
  ) {
    super(label, collapsible);
    this.description = description;
    this.iconPath = typeof icon === "string" ? new vscode.ThemeIcon(icon) : icon;
    this.contextValue = "profileItem";
  }
}

/**
 * ProfileProvider — TreeDataProvider for the "Meu Perfil" view.
 */
export class ProfileProvider implements vscode.TreeDataProvider<ProfileTreeItem> {
  private readonly _onDidChangeTreeData = new vscode.EventEmitter<ProfileTreeItem | undefined>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  constructor(private readonly authService: AuthService) {
    authService.onStateChange(() => this.refresh());
  }

  refresh(): void {
    this._onDidChangeTreeData.fire(undefined);
  }

  getTreeItem(element: ProfileTreeItem): vscode.TreeItem {
    return element;
  }

  getChildren(): ProfileTreeItem[] {
    if (!this.authService.isAuthenticated) {
      const item = new ProfileTreeItem(
        "Não autenticado",
        "Clique para entrar",
        "account"
      );
      item.command = {
        command: "ltdHub.login",
        title: "Entrar no LTD Hub",
      };
      return [item];
    }

    const student = this.authService.student as Student;
    const lastSync = new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

    const statusIcon = student.status === "active" ? "pass" : student.status === "graduated" ? "star" : "error";
    const statusLabel = student.status === "active" ? "Ativo" : student.status === "graduated" ? "Formado" : "Suspenso";

    return [
      this._item("$(account) " + student.full_name, student.email, "person"),
      this._item("Curso", student.course || "Não informado", "mortar-board"),
      this._item("Status", statusLabel, statusIcon),
      this._item(
        "Membro desde",
        new Date(student.enrolled_at).toLocaleDateString("pt-BR"),
        "calendar"
      ),
      this._item("Última sync", lastSync, "sync"),
      this._dashboardButton(),
    ];
  }

  private _item(label: string, desc: string, icon: string): ProfileTreeItem {
    return new ProfileTreeItem(label, desc, icon);
  }

  private _dashboardButton(): ProfileTreeItem {
    const item = new ProfileTreeItem("Abrir Dashboard", "Abre o painel completo", "browser");
    item.command = { command: "ltdHub.openDashboard", title: "Abrir Dashboard" };
    return item;
  }

  dispose(): void {
    this._onDidChangeTreeData.dispose();
  }
}
