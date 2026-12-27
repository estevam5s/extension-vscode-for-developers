import * as vscode from "vscode";
import { WebviewManager } from "./webview.manager";
import { GitHubService } from "../services/github.service";
import { GitHubRepo, RepoAnalytics } from "../types";

/**
 * AnalyticsView — WebviewPanel with commit evolution charts,
 * PR stats, contributors, and language breakdown.
 * Uses Chart.js loaded from CDN (allowed via CSP connect-src).
 */
export class AnalyticsView {
  constructor(
    private readonly webviewManager: WebviewManager,
    private readonly githubService: GitHubService
  ) {}

  async open(repo: GitHubRepo): Promise<void> {
    const key = `ltdHub.analytics.${repo.name}`;
    const panel = this.webviewManager.getOrCreate(
      key,
      `📊 ${repo.name} — Análise`,
      vscode.ViewColumn.Beside
    );

    panel.webview.html = this._loading(panel, repo.name);

    const analytics = await this.githubService.getRepoAnalytics(repo.name);
    if (!analytics) {
      panel.webview.html = this._error(panel, repo.name);
      return;
    }

    panel.webview.html = this._build(panel, analytics);

    panel.webview.onDidReceiveMessage((msg) => {
      if (msg.type === "openBrowser") {
        vscode.env.openExternal(vscode.Uri.parse(msg.payload));
      }
    });
  }

  private _build(panel: vscode.WebviewPanel, a: RepoAnalytics): string {
    const { repo, commits, branches, pullRequests, issues, contributors, commitsByDay, commitsByAuthor, languageStats } = a;

    // Chart data
    const sortedDays = Object.keys(commitsByDay).sort();
    const commitCounts = sortedDays.map((d) => commitsByDay[d]);

    const langLabels = Object.keys(languageStats);
    const langValues = Object.values(languageStats);
    const totalBytes = langValues.reduce((a, b) => a + b, 0);

    const authorLabels = Object.keys(commitsByAuthor).slice(0, 8);
    const authorValues = authorLabels.map((a) => commitsByAuthor[a]);

    const openPRs = pullRequests.filter((p) => p.state === "open").length;
    const closedPRs = pullRequests.filter((p) => p.state === "closed").length;
    const openIssues = issues.filter((i) => i.state === "open").length;
    const closedIssues = issues.filter((i) => i.state === "closed").length;

    const branchList = branches.slice(0, 10).map((b) => `
      <div class="flex items-center gap-2" style="padding:6px 0;border-bottom:1px solid var(--border)">
        <span>⎇</span>
        <span class="text-sm">${b.name}</span>
        ${b.protected ? '<span class="badge blue" style="font-size:10px">protegida</span>' : ""}
      </div>`).join("");

    const contributorList = contributors.slice(0, 8).map((c) => `
      <div class="flex items-center gap-2" style="padding:6px 0;border-bottom:1px solid var(--border)">
        <img src="${c.avatar_url}" width="24" height="24" style="border-radius:50%"/>
        <span class="text-sm" style="flex:1">${c.login}</span>
        <span class="badge blue">${c.contributions} commits</span>
      </div>`).join("");

    const recentCommits = commits.slice(0, 8).map((c) => `
      <div style="padding:8px 0;border-bottom:1px solid var(--border)">
        <div class="flex items-center gap-2" style="justify-content:space-between">
          <span class="text-sm" style="font-weight:600;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">
            ${c.commit.message.split("\n")[0]}
          </span>
          <span class="text-muted text-sm">${new Date(c.commit.author.date).toLocaleDateString("pt-BR")}</span>
        </div>
        <div class="flex items-center gap-2 mt-1 text-muted">
          ${c.author ? `<img src="${c.author.avatar_url}" width="16" height="16" style="border-radius:50%"/>` : ""}
          <span class="text-sm">${c.commit.author.name}</span>
          <code style="font-size:10px;opacity:.6">${c.sha.slice(0, 7)}</code>
        </div>
      </div>`).join("");

    const body = /* html */ `
<div style="height:100vh;display:flex;flex-direction:column">

  <!-- Header -->
  <div style="background:var(--bg-panel);border-bottom:1px solid var(--border);padding:12px 20px;display:flex;align-items:center;justify-content:space-between">
    <div>
      <div class="text-lg">📊 ${repo.name}</div>
      <div class="text-muted text-sm">${repo.description ?? "Sem descrição"} · ${repo.default_branch}</div>
    </div>
    <button class="secondary" onclick="post('openBrowser', '${repo.html_url}')">Ver no GitHub ↗</button>
  </div>

  <div class="scrollable p-4" style="flex:1">

    <!-- Stats -->
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:16px">
      ${[
        ["⭐", String(repo.stargazers_count), "Stars"],
        ["🔀", String(openPRs + "/" + (openPRs + closedPRs)), "PRs (abertas/total)"],
        ["🐛", String(openIssues + "/" + (openIssues + closedIssues)), "Issues (abertas/total)"],
        ["👥", String(contributors.length), "Contribuidores"],
      ].map(([icon, val, label]) => `
        <div class="card" style="text-align:center">
          <div style="font-size:22px">${icon}</div>
          <div style="font-size:20px;font-weight:700;color:var(--info)">${val}</div>
          <div class="text-muted text-sm">${label}</div>
        </div>`).join("")}
    </div>

    <div class="grid-2" style="margin-bottom:16px">
      <!-- Commit chart -->
      <div class="card">
        <h3 style="margin-bottom:12px">Commits — últimos 30 dias</h3>
        <canvas id="commitChart" height="140"></canvas>
      </div>
      <!-- Language chart -->
      <div class="card">
        <h3 style="margin-bottom:12px">Linguagens</h3>
        <canvas id="langChart" height="140"></canvas>
        <div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:6px">
          ${langLabels.map((lang, i) => {
            const colors = ["#4ec9b0","#9cdcfe","#dcdcaa","#ce9178","#569cd6","#c586c0","#4fc1ff","#d7ba7d"];
            const pct = Math.round((langValues[i] / totalBytes) * 100);
            return `<span class="badge" style="background:${colors[i % colors.length]}22;color:${colors[i % colors.length]}">${lang} ${pct}%</span>`;
          }).join("")}
        </div>
      </div>
    </div>

    <div class="grid-2" style="margin-bottom:16px">
      <!-- Author chart -->
      <div class="card">
        <h3 style="margin-bottom:12px">Commits por Contribuidor</h3>
        <canvas id="authorChart" height="160"></canvas>
      </div>
      <!-- Branches -->
      <div class="card">
        <h3 style="margin-bottom:12px">Branches (${branches.length})</h3>
        <div>${branchList || '<p class="text-muted">Nenhuma branch.</p>'}</div>
      </div>
    </div>

    <!-- Contributors -->
    <div class="card" style="margin-bottom:16px">
      <h3 style="margin-bottom:12px">Contribuidores</h3>
      ${contributorList || '<p class="text-muted">Nenhum contribuidor.</p>'}
    </div>

    <!-- Recent commits -->
    <div class="card">
      <h3 style="margin-bottom:12px">Commits Recentes</h3>
      ${recentCommits || '<p class="text-muted">Nenhum commit.</p>'}
    </div>

  </div>
</div>`;

    const scripts = `
// Load Chart.js
(function() {
  const s = document.createElement('script');
  s.src = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js';
  s.onload = initCharts;
  document.head.appendChild(s);
})();

function initCharts() {
  const days = ${JSON.stringify(sortedDays.map(d => d.slice(5)))};
  const counts = ${JSON.stringify(commitCounts)};
  const langLabels = ${JSON.stringify(langLabels)};
  const langValues = ${JSON.stringify(langValues)};
  const authorLabels = ${JSON.stringify(authorLabels)};
  const authorValues = ${JSON.stringify(authorValues)};

  const palette = ['#4ec9b0','#9cdcfe','#dcdcaa','#ce9178','#569cd6','#c586c0','#4fc1ff','#d7ba7d'];

  // Commit activity
  new Chart(document.getElementById('commitChart'), {
    type: 'bar',
    data: {
      labels: days,
      datasets: [{ label: 'Commits', data: counts, backgroundColor: '#569cd688', borderColor: '#569cd6', borderWidth: 1 }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: '#888', font: { size: 9 }, maxTicksLimit: 10 }, grid: { color: '#ffffff08' } },
        y: { ticks: { color: '#888' }, grid: { color: '#ffffff08' }, beginAtZero: true }
      }
    }
  });

  // Languages pie
  new Chart(document.getElementById('langChart'), {
    type: 'doughnut',
    data: { labels: langLabels, datasets: [{ data: langValues, backgroundColor: palette }] },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } }
    }
  });

  // Authors bar
  new Chart(document.getElementById('authorChart'), {
    type: 'bar',
    data: {
      labels: authorLabels,
      datasets: [{ label: 'Commits', data: authorValues, backgroundColor: palette }]
    },
    options: {
      indexAxis: 'y',
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: '#888' }, grid: { color: '#ffffff08' } },
        y: { ticks: { color: '#888', font: { size: 10 } }, grid: { color: '#ffffff08' } }
      }
    }
  });
}`;

    return this.webviewManager.wrapHtml(panel, `${repo.name} — Análise`, body, scripts);
  }

  private _loading(panel: vscode.WebviewPanel, name: string): string {
    const body = `
      <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;gap:16px">
        <span style="font-size:48px">📊</span>
        <h2>Carregando análise de ${name}...</h2>
        <p class="text-muted">Buscando commits, PRs, issues e contribuidores no GitHub</p>
      </div>`;
    return this.webviewManager.wrapHtml(panel, `${name} — Análise`, body);
  }

  private _error(panel: vscode.WebviewPanel, name: string): string {
    const body = `
      <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;gap:16px">
        <span style="font-size:48px">⚠️</span>
        <h2>Erro ao carregar ${name}</h2>
        <p class="text-muted">Verifique sua conexão e o token do GitHub.</p>
      </div>`;
    return this.webviewManager.wrapHtml(panel, `${name} — Erro`, body);
  }
}
