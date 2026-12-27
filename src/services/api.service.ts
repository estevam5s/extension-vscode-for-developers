import * as https from "https";
import * as http from "http";
import { Student, StudentProject, ApiKey } from "../types";
import { DEFAULT_API_URL, FALLBACK_API_URLS, REQUEST_TIMEOUT_MS } from "../constants";
import { logger } from "../utils/logger";

interface ApiResponse<T> {
  data?: T;
  error?: string;
  status: number;
}

/**
 * ApiService — interacts with the LTD REST API v1.
 * Auto-discovers the working base URL on first request:
 *   1. Tries the configured URL (from VS Code settings)
 *   2. Falls back to localhost:4880, then localhost:3000
 */
export class ApiService {
  private baseUrl: string;
  private apiKey: string;
  private resolvedUrl: string | null = null; // cached after first successful connection

  constructor(apiKey: string, baseUrl: string = DEFAULT_API_URL) {
    this.apiKey = apiKey;
    this.baseUrl = baseUrl;
  }

  updateApiKey(apiKey: string): void {
    this.apiKey = apiKey;
    this.resolvedUrl = null; // reset so next request re-validates
  }

  updateBaseUrl(url: string): void {
    this.baseUrl = url;
    this.resolvedUrl = null;
  }

  getBaseUrl(): string {
    return this.resolvedUrl ?? this.baseUrl;
  }

  // ── HTTP Core ───────────────────────────────────────────────────────────────

  private rawRequest<T>(
    baseUrl: string,
    method: string,
    path: string,
    body?: unknown
  ): Promise<ApiResponse<T>> {
    return new Promise((resolve) => {
      let url: URL;
      try {
        // Concatenate directly — never use new URL(path, base) when path starts
        // with "/" because it discards the base path (e.g. /api/v1).
        url = new URL(baseUrl + path);
      } catch {
        resolve({ error: "URL inválida: " + baseUrl + path, status: 0 });
        return;
      }

      const isHttps = url.protocol === "https:";
      const transport = isHttps ? https : http;
      const bodyStr = body ? JSON.stringify(body) : undefined;

      const options: http.RequestOptions = {
        hostname: url.hostname,
        port: url.port || (isHttps ? 443 : 80),
        path: url.pathname + url.search,
        method,
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          "Content-Type": "application/json",
          Accept: "application/json",
          ...(bodyStr ? { "Content-Length": Buffer.byteLength(bodyStr) } : {}),
        },
        timeout: REQUEST_TIMEOUT_MS,
      };

      const req = transport.request(options, (res) => {
        let raw = "";
        res.on("data", (chunk) => (raw += chunk));
        res.on("end", () => {
          try {
            const parsed = JSON.parse(raw);
            if ((res.statusCode ?? 0) >= 400) {
              resolve({
                error: parsed.error ?? parsed.message ?? "Request failed",
                status: res.statusCode ?? 500,
              });
            } else {
              resolve({ data: parsed as T, status: res.statusCode ?? 200 });
            }
          } catch {
            resolve({ error: "Resposta inválida (não é JSON)", status: res.statusCode ?? 500 });
          }
        });
      });

      req.on("timeout", () => {
        req.destroy();
        resolve({ error: "Timeout", status: 408 });
      });

      req.on("error", (err) => {
        resolve({ error: err.message, status: 0 });
      });

      if (bodyStr) req.write(bodyStr);
      req.end();
    });
  }

  /**
   * Tries the primary URL, then each fallback until one responds with HTTP (any status).
   * A status=0 means the server is unreachable (connection refused, DNS fail, timeout).
   */
  private async resolveWorkingUrl(): Promise<string> {
    if (this.resolvedUrl) return this.resolvedUrl;

    // Deduplicate: configured URL first, then fallbacks (skip duplicates)
    const seen = new Set<string>();
    const candidates: string[] = [];
    for (const u of [this.baseUrl, ...FALLBACK_API_URLS]) {
      const normalized = u.replace(/\/+$/, "");
      if (!seen.has(normalized)) { seen.add(normalized); candidates.push(normalized); }
    }

    logger.info(`[URL Discovery] Testando ${candidates.length} URLs: ${candidates.join(", ")}`);

    for (const url of candidates) {
      logger.info(`[URL Discovery] Tentando: ${url}/me`);
      const res = await this.rawRequest<unknown>(url, "GET", "/me");
      logger.info(`[URL Discovery] Resultado ${url} → status=${res.status}, error=${res.error ?? "nenhum"}`);
      if (res.status !== 0) {
        logger.info(`[URL Discovery] ✅ URL funcional encontrada: ${url} (HTTP ${res.status})`);
        this.resolvedUrl = url;
        return url;
      }
    }

    logger.error(`[URL Discovery] ❌ Nenhuma URL acessível. Usando padrão: ${this.baseUrl}`);
    this.resolvedUrl = this.baseUrl;
    return this.baseUrl;
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown
  ): Promise<ApiResponse<T>> {
    const base = await this.resolveWorkingUrl();
    return this.rawRequest<T>(base, method, path, body);
  }

  // ── Auth / Profile ──────────────────────────────────────────────────────────

  async getProfile(): Promise<Student | null> {
    const res = await this.request<Student>("GET", "/me");
    if (res.error || !res.data) {
      logger.error("Failed to fetch profile", res.error);
      return null;
    }
    return res.data;
  }

  async getProfileDetailed(): Promise<{
    profile: Student | null;
    httpStatus: number;
    networkError: boolean;
    url: string;
  }> {
    const base = await this.resolveWorkingUrl();
    const url = base + "/me";
    const res = await this.rawRequest<Student>(base, "GET", "/me");
    if (res.status === 0) {
      return { profile: null, httpStatus: 0, networkError: true, url };
    }
    return {
      profile: res.data ?? null,
      httpStatus: res.status,
      networkError: false,
      url,
    };
  }

  async updateProfile(data: Partial<Pick<Student, "full_name" | "bio">>): Promise<Student | null> {
    const res = await this.request<Student>("PATCH", "/me", data);
    if (res.error || !res.data) {
      logger.error("Failed to update profile", res.error);
      return null;
    }
    return res.data;
  }

  async validateApiKey(): Promise<boolean> {
    const res = await this.request<Student>("GET", "/me");
    return res.status === 200 && !!res.data;
  }

  // ── Projects ────────────────────────────────────────────────────────────────

  async getProjects(): Promise<StudentProject[]> {
    const res = await this.request<{ data: StudentProject[] }>("GET", "/students/projects");
    return res.data?.data ?? [];
  }

  async submitProject(data: {
    title: string;
    description: string;
    github_url?: string;
  }): Promise<StudentProject | null> {
    const res = await this.request<StudentProject>("POST", "/student-projects", data);
    if (res.error || !res.data) {
      logger.error("Failed to submit project", res.error);
      return null;
    }
    return res.data;
  }

  // ── API Keys ────────────────────────────────────────────────────────────────

  async getApiKeys(): Promise<ApiKey[]> {
    const res = await this.request<{ data: ApiKey[] }>("GET", "/me/keys");
    return res.data?.data ?? [];
  }

  // ── AI Chat ─────────────────────────────────────────────────────────────────

  async chat(messages: { role: string; content: string }[]): Promise<string> {
    const res = await this.request<{ message: string }>("POST", "/ai/chat", {
      messages,
      model: "openai/gpt-4o-mini",
    });
    return res.data?.message ?? "Erro ao processar resposta da IA.";
  }
}
