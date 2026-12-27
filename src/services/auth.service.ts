import * as vscode from "vscode";
import { StorageService } from "./storage.service";
import { ApiService } from "./api.service";
import { AuthSession, Student } from "../types";
import { logger } from "../utils/logger";

export type AuthState = "authenticated" | "unauthenticated" | "checking";

/**
 * AuthService — manages authentication lifecycle.
 * Emits state changes via EventEmitter so providers can react.
 */
export class AuthService {
  private _state: AuthState = "checking";
  private _student: Student | null = null;

  private readonly _onStateChange = new vscode.EventEmitter<AuthState>();
  readonly onStateChange = this._onStateChange.event;

  constructor(
    private readonly storage: StorageService,
    private readonly apiService: ApiService
  ) {}

  get state(): AuthState {
    return this._state;
  }

  get student(): Student | null {
    return this._student;
  }

  get isAuthenticated(): boolean {
    return this._state === "authenticated";
  }

  getApiBaseUrl(): string {
    return this.apiService.getBaseUrl();
  }

  // ── Initialize ───────────────────────────────────────────────────────────────

  async initialize(): Promise<void> {
    this._state = "checking";
    this._onStateChange.fire("checking");

    const session = await this.storage.getSession();
    if (session) {
      this.apiService.updateApiKey(session.apiKey);
      const profile = await this.apiService.getProfile();
      if (profile) {
        this._student = profile;
        this._state = "authenticated";
        this.storage.saveStudent(profile);
        this._onStateChange.fire("authenticated");
        logger.info("Session restored", { email: profile.email });
        return;
      }
      await this.storage.clearSession();
    }

    // Try from raw credentials
    const apiKey = await this.storage.getApiKey();
    if (apiKey) {
      this.apiService.updateApiKey(apiKey);
      const profile = await this.apiService.getProfile();
      if (profile) {
        this._student = profile;
        this._state = "authenticated";
        await this._saveSession(apiKey, profile);
        this._onStateChange.fire("authenticated");
        logger.info("Authenticated from stored key", { email: profile.email });
        return;
      }
      await this.storage.clearCredentials();
    }

    this._state = "unauthenticated";
    this._onStateChange.fire("unauthenticated");
  }

  // ── Login ─────────────────────────────────────────────────────────────────────

  async login(email: string, apiKey: string): Promise<{ success: boolean; error?: string }> {
    try {
      this.apiService.updateApiKey(apiKey);
      const result = await this.apiService.getProfileDetailed();

      if (result.networkError) {
        return { success: false, error: `Servidor inacessível (${result.url}). Verifique se o servidor está rodando e se a URL da API está correta nas configurações da extensão (ltdHub.apiUrl).` };
      }

      if (result.httpStatus === 401) {
        return { success: false, error: `API Key inválida. Verifique se copiou a key completa começando com biz_` };
      }

      if (result.httpStatus === 404 || !result.profile) {
        return { success: false, error: `Conta não encontrada no servidor (${result.url}). Verifique se as credenciais foram geradas neste servidor.` };
      }

      const profile = result.profile;

      if (profile.email.toLowerCase() !== email.toLowerCase()) {
        return { success: false, error: `E-mail incorreto. A API Key pertence à conta: ${profile.email}` };
      }

      if (profile.status === "suspended") {
        return { success: false, error: "Sua conta está suspensa. Entre em contato com o administrador." };
      }

      this._student = profile;
      this._state = "authenticated";
      await this.storage.saveCredentials(email, apiKey);
      await this._saveSession(apiKey, profile);
      this.storage.saveStudent(profile);
      this._onStateChange.fire("authenticated");
      logger.info("Login successful", { email });
      return { success: true };
    } catch (error) {
      logger.error("Login error", error);
      return { success: false, error: `Erro inesperado: ${error instanceof Error ? error.message : String(error)}` };
    }
  }

  // ── Logout ────────────────────────────────────────────────────────────────────

  async logout(): Promise<void> {
    this._student = null;
    this._state = "unauthenticated";
    await this.storage.clearAll();
    this._onStateChange.fire("unauthenticated");
    logger.info("Logged out");
  }

  // ── Refresh Profile ────────────────────────────────────────────────────────────

  async refreshProfile(): Promise<Student | null> {
    if (!this.isAuthenticated) return null;
    const profile = await this.apiService.getProfile();
    if (profile) {
      this._student = profile;
      this.storage.saveStudent(profile);
    }
    return profile;
  }

  // ── Private ──────────────────────────────────────────────────────────────────

  private async _saveSession(apiKey: string, student: Student): Promise<void> {
    const session: AuthSession = {
      student,
      apiKey,
      expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000, // 7 days
    };
    await this.storage.saveSession(session);
  }

  dispose(): void {
    this._onStateChange.dispose();
  }
}
