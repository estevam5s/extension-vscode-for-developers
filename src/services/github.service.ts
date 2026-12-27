import * as https from "https";
import {
  GitHubRepo,
  GitHubCommit,
  GitHubBranch,
  GitHubPullRequest,
  GitHubIssue,
  GitHubContributor,
  RepoAnalytics,
} from "../types";
import { GITHUB_API_BASE, GITHUB_ORG, REQUEST_TIMEOUT_MS } from "../constants";
import { logger } from "../utils/logger";

/**
 * GitHubService — interacts with GitHub REST API v3.
 * Scoped to the ltd-estacio organization.
 */
export class GitHubService {
  private readonly token: string;
  private readonly org: string;

  constructor(token: string, org: string = GITHUB_ORG) {
    this.token = token;
    this.org = org;
  }

  // ── HTTP Core ────────────────────────────────────────────────────────────────

  private request<T>(path: string, method = "GET", body?: unknown): Promise<T | null> {
    return new Promise((resolve) => {
      const bodyStr = body ? JSON.stringify(body) : undefined;
      const options: https.RequestOptions = {
        hostname: "api.github.com",
        path,
        method,
        headers: {
          Authorization: `token ${this.token}`,
          "User-Agent": "ltd-hub-vscode/1.0.0",
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          "Content-Type": "application/json",
          ...(bodyStr ? { "Content-Length": Buffer.byteLength(bodyStr) } : {}),
        },
        timeout: REQUEST_TIMEOUT_MS,
      };

      const req = https.request(options, (res) => {
        let raw = "";
        res.on("data", (c) => (raw += c));
        res.on("end", () => {
          try {
            if ((res.statusCode ?? 0) >= 400) {
              logger.warn(`GitHub API ${path} → ${res.statusCode}`, raw);
              resolve(null);
            } else {
              resolve(JSON.parse(raw) as T);
            }
          } catch {
            resolve(null);
          }
        });
      });
      req.on("timeout", () => { req.destroy(); resolve(null); });
      req.on("error", (e) => { logger.error("GitHub request error", e); resolve(null); });
      if (bodyStr) req.write(bodyStr);
      req.end();
    });
  }

  // ── Organization ─────────────────────────────────────────────────────────────

  async getOrgRepos(perPage = 100): Promise<GitHubRepo[]> {
    const data = await this.request<GitHubRepo[]>(
      `/orgs/${this.org}/repos?per_page=${perPage}&sort=pushed&type=all`
    );
    return data ?? [];
  }

  async searchRepos(query: string): Promise<GitHubRepo[]> {
    const data = await this.request<{ items: GitHubRepo[] }>(
      `/search/repositories?q=${encodeURIComponent(query + ` org:${this.org}`)}&sort=updated&per_page=30`
    );
    return data?.items ?? [];
  }

  // ── Repository ───────────────────────────────────────────────────────────────

  async getRepo(repoName: string): Promise<GitHubRepo | null> {
    return this.request<GitHubRepo>(`/repos/${this.org}/${repoName}`);
  }

  async getCommits(repoName: string, perPage = 50): Promise<GitHubCommit[]> {
    const data = await this.request<GitHubCommit[]>(
      `/repos/${this.org}/${repoName}/commits?per_page=${perPage}`
    );
    return data ?? [];
  }

  async getBranches(repoName: string): Promise<GitHubBranch[]> {
    const data = await this.request<GitHubBranch[]>(
      `/repos/${this.org}/${repoName}/branches?per_page=100`
    );
    return data ?? [];
  }

  async getPullRequests(repoName: string, state: "open" | "closed" | "all" = "all"): Promise<GitHubPullRequest[]> {
    const data = await this.request<GitHubPullRequest[]>(
      `/repos/${this.org}/${repoName}/pulls?state=${state}&per_page=50`
    );
    return data ?? [];
  }

  async getIssues(repoName: string, state: "open" | "closed" | "all" = "all"): Promise<GitHubIssue[]> {
    const data = await this.request<GitHubIssue[]>(
      `/repos/${this.org}/${repoName}/issues?state=${state}&per_page=50`
    );
    return data ?? [];
  }

  async getContributors(repoName: string): Promise<GitHubContributor[]> {
    const data = await this.request<GitHubContributor[]>(
      `/repos/${this.org}/${repoName}/contributors?per_page=30`
    );
    return data ?? [];
  }

  async getLanguages(repoName: string): Promise<Record<string, number>> {
    const data = await this.request<Record<string, number>>(
      `/repos/${this.org}/${repoName}/languages`
    );
    return data ?? {};
  }

  async createIssue(repoName: string, title: string, body: string, labels: string[] = []): Promise<GitHubIssue | null> {
    return this.request<GitHubIssue>(
      `/repos/${this.org}/${repoName}/issues`,
      "POST",
      { title, body, labels }
    );
  }

  // ── Analytics Aggregation ────────────────────────────────────────────────────

  async getRepoAnalytics(repoName: string): Promise<RepoAnalytics | null> {
    const [repo, commits, branches, pullRequests, issues, contributors, languageStats] =
      await Promise.all([
        this.getRepo(repoName),
        this.getCommits(repoName, 100),
        this.getBranches(repoName),
        this.getPullRequests(repoName, "all"),
        this.getIssues(repoName, "all"),
        this.getContributors(repoName),
        this.getLanguages(repoName),
      ]);

    if (!repo) return null;

    // Aggregate commits by day (last 30 days)
    const commitsByDay: Record<string, number> = {};
    const now = Date.now();
    const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;

    for (const commit of commits) {
      const date = commit.commit.author.date.slice(0, 10);
      const ts = new Date(date).getTime();
      if (ts >= thirtyDaysAgo) {
        commitsByDay[date] = (commitsByDay[date] ?? 0) + 1;
      }
    }

    // Fill missing days with 0
    for (let d = 0; d < 30; d++) {
      const date = new Date(now - d * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      if (!commitsByDay[date]) commitsByDay[date] = 0;
    }

    // Commits by author
    const commitsByAuthor: Record<string, number> = {};
    for (const commit of commits) {
      const name = commit.author?.login ?? commit.commit.author.name;
      commitsByAuthor[name] = (commitsByAuthor[name] ?? 0) + 1;
    }

    return {
      repo,
      commits,
      branches,
      pullRequests,
      issues,
      contributors,
      commitsByDay,
      commitsByAuthor,
      languageStats,
    };
  }
}
