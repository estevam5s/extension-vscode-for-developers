import * as vscode from "vscode";
import * as path from "path";
import { logger } from "../utils/logger";

/**
 * WebviewManager — factory & registry for all WebviewPanels.
 * Prevents duplicate panels for the same key.
 */
export class WebviewManager {
  private readonly panels = new Map<string, vscode.WebviewPanel>();

  constructor(private readonly extensionUri: vscode.Uri) {}

  /**
   * Get or create a webview panel.
   * If one already exists for `key`, reveal it instead of creating a new one.
   */
  getOrCreate(
    key: string,
    title: string,
    column: vscode.ViewColumn = vscode.ViewColumn.One
  ): vscode.WebviewPanel {
    const existing = this.panels.get(key);
    if (existing) {
      existing.reveal(column);
      return existing;
    }

    const panel = vscode.window.createWebviewPanel(key, title, column, {
      enableScripts: true,
      retainContextWhenHidden: true,
      localResourceRoots: [
        vscode.Uri.joinPath(this.extensionUri, "media"),
        vscode.Uri.joinPath(this.extensionUri, "dist"),
      ],
    });

    this.panels.set(key, panel);
    panel.onDidDispose(() => {
      this.panels.delete(key);
      logger.debug(`Webview disposed: ${key}`);
    });

    return panel;
  }

  dispose(key: string): void {
    this.panels.get(key)?.dispose();
  }

  disposeAll(): void {
    for (const panel of this.panels.values()) panel.dispose();
    this.panels.clear();
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  /** Returns a VS Code webview URI for a media file. */
  mediaUri(panel: vscode.WebviewPanel, filename: string): vscode.Uri {
    return panel.webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, "media", filename)
    );
  }

  /** Wraps HTML content in a full document with CSP and base styles. */
  wrapHtml(panel: vscode.WebviewPanel, title: string, body: string, scripts = ""): string {
    const nonce = this._nonce();
    const cspSource = panel.webview.cspSource;
    return /* html */ `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="Content-Security-Policy" content="
    default-src 'none';
    style-src ${cspSource} 'unsafe-inline';
    script-src 'nonce-${nonce}' ${cspSource};
    img-src ${cspSource} https: data:;
    font-src ${cspSource};
    connect-src https: http:;
  "/>
  <title>${title}</title>
  <style>
    :root {
      --bg: var(--vscode-editor-background);
      --bg-panel: var(--vscode-sideBar-background);
      --bg-widget: var(--vscode-editorWidget-background);
      --fg: var(--vscode-editor-foreground);
      --fg-muted: var(--vscode-descriptionForeground);
      --accent: var(--vscode-button-background);
      --accent-fg: var(--vscode-button-foreground);
      --accent-hover: var(--vscode-button-hoverBackground);
      --border: var(--vscode-panel-border);
      --input-bg: var(--vscode-input-background);
      --input-border: var(--vscode-input-border);
      --success: #4ec9b0;
      --warning: #dcdcaa;
      --error: #f44747;
      --info: #9cdcfe;
      --radius: 6px;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: var(--vscode-font-family);
      font-size: var(--vscode-font-size);
      background: var(--bg);
      color: var(--fg);
      line-height: 1.5;
      overflow-x: hidden;
    }
    a { color: var(--info); text-decoration: none; }
    a:hover { text-decoration: underline; }
    button {
      cursor: pointer;
      border: none;
      border-radius: var(--radius);
      padding: 6px 14px;
      font-size: 13px;
      font-family: inherit;
      transition: opacity .15s;
    }
    button:hover { opacity: .85; }
    button.primary {
      background: var(--accent);
      color: var(--accent-fg);
    }
    button.secondary {
      background: transparent;
      border: 1px solid var(--border);
      color: var(--fg);
    }
    input, textarea, select {
      background: var(--input-bg);
      border: 1px solid var(--input-border, var(--border));
      color: var(--fg);
      border-radius: var(--radius);
      padding: 6px 10px;
      font-size: 13px;
      font-family: inherit;
      width: 100%;
      outline: none;
    }
    input:focus, textarea:focus, select:focus {
      border-color: var(--accent);
    }
    .card {
      background: var(--bg-panel);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 16px;
    }
    .badge {
      display: inline-flex;
      align-items: center;
      padding: 2px 8px;
      border-radius: 12px;
      font-size: 11px;
      font-weight: 600;
    }
    .badge.green  { background: rgba(78,201,176,.15); color: var(--success); }
    .badge.yellow { background: rgba(220,220,170,.15); color: var(--warning); }
    .badge.red    { background: rgba(244,71,71,.15); color: var(--error); }
    .badge.blue   { background: rgba(156,220,254,.15); color: var(--info); }
    .flex { display: flex; }
    .items-center { align-items: center; }
    .gap-2 { gap: 8px; }
    .gap-4 { gap: 16px; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
    .mt-1 { margin-top: 4px; }
    .mt-2 { margin-top: 8px; }
    .mt-4 { margin-top: 16px; }
    .text-muted { color: var(--fg-muted); font-size: 12px; }
    .text-sm { font-size: 12px; }
    .text-lg { font-size: 16px; font-weight: 600; }
    .w-full { width: 100%; }
    .p-4 { padding: 16px; }
    .scrollable { overflow-y: auto; max-height: calc(100vh - 60px); }
  </style>
</head>
<body>
  ${body}
  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();
    function post(type, payload) { vscode.postMessage({ type, payload }); }
    ${scripts}
  </script>
</body>
</html>`;
  }

  private _nonce(): string {
    let text = "";
    const possible = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    for (let i = 0; i < 32; i++) text += possible.charAt(Math.floor(Math.random() * possible.length));
    return text;
  }
}
