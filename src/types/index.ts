// ─── Core Domain Types ─────────────────────────────────────────────────────

export interface Student {
  id: string;
  auth_user_id: string;
  full_name: string;
  email: string;
  course: string;
  bio: string | null;
  status: "active" | "suspended" | "graduated";
  enrolled_at: string;
  updated_at: string;
}

export interface StudentProject {
  id: string;
  title: string;
  description: string;
  github_url: string | null;
  status: "pending" | "in_review" | "approved" | "rejected";
  feedback: string | null;
  student_id: string;
  team_id: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ApiKey {
  id: string;
  name: string;
  key: string;
  scopes: string[];
  is_active: boolean;
  last_used_at: string | null;
  request_count: number;
  expires_at: string | null;
  created_at: string;
}

// ─── GitHub Types ───────────────────────────────────────────────────────────

export interface GitHubRepo {
  id: number;
  name: string;
  full_name: string;
  description: string | null;
  html_url: string;
  clone_url: string;
  ssh_url: string;
  default_branch: string;
  private: boolean;
  language: string | null;
  stargazers_count: number;
  forks_count: number;
  open_issues_count: number;
  size: number;
  pushed_at: string;
  updated_at: string;
  created_at: string;
  topics: string[];
  archived: boolean;
}

export interface GitHubCommit {
  sha: string;
  commit: {
    message: string;
    author: {
      name: string;
      email: string;
      date: string;
    };
  };
  author: {
    login: string;
    avatar_url: string;
  } | null;
  html_url: string;
  stats?: {
    additions: number;
    deletions: number;
    total: number;
  };
}

export interface GitHubBranch {
  name: string;
  commit: { sha: string; url: string };
  protected: boolean;
}

export interface GitHubPullRequest {
  id: number;
  number: number;
  title: string;
  state: "open" | "closed" | "merged";
  html_url: string;
  user: { login: string; avatar_url: string };
  created_at: string;
  merged_at: string | null;
  additions: number;
  deletions: number;
  changed_files: number;
}

export interface GitHubIssue {
  id: number;
  number: number;
  title: string;
  state: "open" | "closed";
  html_url: string;
  labels: { name: string; color: string }[];
  assignee: { login: string; avatar_url: string } | null;
  created_at: string;
  closed_at: string | null;
  body: string | null;
}

export interface GitHubContributor {
  login: string;
  avatar_url: string;
  contributions: number;
  html_url: string;
}

export interface RepoAnalytics {
  repo: GitHubRepo;
  commits: GitHubCommit[];
  branches: GitHubBranch[];
  pullRequests: GitHubPullRequest[];
  issues: GitHubIssue[];
  contributors: GitHubContributor[];
  commitsByDay: Record<string, number>;
  commitsByAuthor: Record<string, number>;
  languageStats: Record<string, number>;
}

// ─── Auth Types ─────────────────────────────────────────────────────────────

export interface AuthCredentials {
  apiKey: string;
  email: string;
}

export interface AuthSession {
  student: Student;
  apiKey: string;
  expiresAt: number;
}

// ─── WebView Message Types ───────────────────────────────────────────────────

export type WebviewMessageType =
  | "ready"
  | "login"
  | "logout"
  | "openProject"
  | "submitProject"
  | "createIssue"
  | "cloneRepo"
  | "openBrowser"
  | "refreshData"
  | "updateProfile"
  | "showNotification";

export interface WebviewMessage<T = unknown> {
  type: WebviewMessageType;
  payload?: T;
}

export interface ExtensionMessage<T = unknown> {
  type: string;
  payload?: T;
}

// ─── Tree Item Context Values ────────────────────────────────────────────────

export type TreeItemContext =
  | "profile"
  | "project"
  | "project-pending"
  | "project-approved"
  | "project-rejected"
  | "repository"
  | "repository-archived"
  | "loading"
  | "empty"
  | "section";
