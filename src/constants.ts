export const EXTENSION_ID = "ltdHub";
export const EXTENSION_NAME = "LTD Hub";

export const CONFIG_KEYS = {
  API_URL: "ltdHub.apiUrl",
  GITHUB_ORG: "ltdHub.githubOrg",
  AUTO_SYNC: "ltdHub.autoSync",
  SYNC_INTERVAL: "ltdHub.syncIntervalMinutes",
} as const;

export const SECRET_KEYS = {
  API_KEY: "ltd.apiKey",
  EMAIL: "ltd.email",
  SESSION: "ltd.session",
} as const;

export const STATE_KEYS = {
  STUDENT: "ltd.student",
  PROJECTS: "ltd.projects",
  REPOSITORIES: "ltd.repositories",
  LAST_SYNC: "ltd.lastSync",
} as const;

export const COMMANDS = {
  LOGIN: "ltdHub.login",
  LOGOUT: "ltdHub.logout",
  OPEN_DASHBOARD: "ltdHub.openDashboard",
  OPEN_PROJECT_DETAIL: "ltdHub.openProjectDetail",
  OPEN_ANALYTICS: "ltdHub.openAnalytics",
  CLONE_REPO: "ltdHub.cloneRepo",
  OPEN_IN_BROWSER: "ltdHub.openInBrowser",
  REFRESH_PROJECTS: "ltdHub.refreshProjects",
  REFRESH_REPOSITORIES: "ltdHub.refreshRepositories",
  SUBMIT_PROJECT: "ltdHub.submitProject",
  CREATE_ISSUE: "ltdHub.createIssue",
  SYNC_ALL: "ltdHub.syncAll",
} as const;

export const VIEW_IDS = {
  PROFILE: "ltd.profile",
  PROJECTS: "ltd.projects",
  REPOSITORIES: "ltd.repositories",
} as const;

export const GITHUB_API_BASE = "https://api.github.com";
export const GITHUB_ORG = "ltd-estacio";
export const DEFAULT_API_URL = "https://ltd-analise-de-business-plans.vercel.app/api/v1";
export const FALLBACK_API_URLS = [
  "http://localhost:4880/api/v1",
  "http://localhost:3000/api/v1",
];

export const STATUS_BAR_PRIORITY = 100;
export const SYNC_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes
export const REQUEST_TIMEOUT_MS = 15_000;
