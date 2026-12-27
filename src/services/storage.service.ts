import * as vscode from "vscode";
import { SECRET_KEYS, STATE_KEYS } from "../constants";
import { AuthSession, Student, StudentProject, GitHubRepo } from "../types";
import { logger } from "../utils/logger";

/**
 * StorageService — handles all persistence:
 * - SecretStorage for sensitive data (API key, email)
 * - globalState for cached domain data
 */
export class StorageService {
  constructor(
    private readonly secrets: vscode.SecretStorage,
    private readonly state: vscode.Memento
  ) {}

  // ── Credentials ────────────────────────────────────────────────────────────

  async saveCredentials(email: string, apiKey: string): Promise<void> {
    await this.secrets.store(SECRET_KEYS.EMAIL, email);
    await this.secrets.store(SECRET_KEYS.API_KEY, apiKey);
    logger.info("Credentials saved to SecretStorage");
  }

  async getApiKey(): Promise<string | undefined> {
    return this.secrets.get(SECRET_KEYS.API_KEY);
  }

  async getEmail(): Promise<string | undefined> {
    return this.secrets.get(SECRET_KEYS.EMAIL);
  }

  async clearCredentials(): Promise<void> {
    await this.secrets.delete(SECRET_KEYS.EMAIL);
    await this.secrets.delete(SECRET_KEYS.API_KEY);
    logger.info("Credentials cleared");
  }

  async hasCredentials(): Promise<boolean> {
    const key = await this.getApiKey();
    return !!key;
  }

  // ── Session ─────────────────────────────────────────────────────────────────

  async saveSession(session: AuthSession): Promise<void> {
    await this.secrets.store(SECRET_KEYS.SESSION, JSON.stringify(session));
  }

  async getSession(): Promise<AuthSession | null> {
    try {
      const raw = await this.secrets.get(SECRET_KEYS.SESSION);
      if (!raw) return null;
      const session: AuthSession = JSON.parse(raw);
      if (Date.now() > session.expiresAt) {
        await this.clearSession();
        return null;
      }
      return session;
    } catch {
      return null;
    }
  }

  async clearSession(): Promise<void> {
    await this.secrets.delete(SECRET_KEYS.SESSION);
  }

  // ── Cached Domain Data ──────────────────────────────────────────────────────

  saveStudent(student: Student): void {
    this.state.update(STATE_KEYS.STUDENT, student);
  }

  getStudent(): Student | undefined {
    return this.state.get<Student>(STATE_KEYS.STUDENT);
  }

  saveProjects(projects: StudentProject[]): void {
    this.state.update(STATE_KEYS.PROJECTS, projects);
  }

  getProjects(): StudentProject[] {
    return this.state.get<StudentProject[]>(STATE_KEYS.PROJECTS) ?? [];
  }

  saveRepositories(repos: GitHubRepo[]): void {
    this.state.update(STATE_KEYS.REPOSITORIES, repos);
  }

  getRepositories(): GitHubRepo[] {
    return this.state.get<GitHubRepo[]>(STATE_KEYS.REPOSITORIES) ?? [];
  }

  saveLastSync(date: Date): void {
    this.state.update(STATE_KEYS.LAST_SYNC, date.toISOString());
  }

  getLastSync(): Date | null {
    const raw = this.state.get<string>(STATE_KEYS.LAST_SYNC);
    return raw ? new Date(raw) : null;
  }

  async clearAll(): Promise<void> {
    await this.clearCredentials();
    await this.clearSession();
    this.state.update(STATE_KEYS.STUDENT, undefined);
    this.state.update(STATE_KEYS.PROJECTS, undefined);
    this.state.update(STATE_KEYS.REPOSITORIES, undefined);
    this.state.update(STATE_KEYS.LAST_SYNC, undefined);
  }
}
