import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const GITHUB_USER = process.env.GITHUB_USER || 'yuremarketing';
export const OUTPUT_DIR = process.env.OUTPUT_DIR || path.resolve(process.cwd(), 'dist');

export const THEMES = {
  dark: {
    bg: '#0D1117',
    surface: '#161B22',
    border: '#30363D',
    text: '#E6EDF3',
    muted: '#8B949E',
    accent: '#007ACC',
    accentSoft: '#58A6FF',
    neon: '#39D353',
    purple: '#D2A8FF',
    barTrack: '#21262D',
    cell0: '#161B22',
    cell1: '#0E4429',
    cell2: '#006D32',
    cell3: '#26A641',
    cell4: '#39D353',
  },
  light: {
    bg: '#FFFFFF',
    surface: '#F6F8FA',
    border: '#D0D7DE',
    text: '#1F2328',
    muted: '#656D76',
    accent: '#1E4395',
    accentSoft: '#0969DA',
    neon: '#1A7F37',
    purple: '#8250DF',
    barTrack: '#EAEEF2',
    cell0: '#EBEDF0',
    cell1: '#9BE9A8',
    cell2: '#40C463',
    cell3: '#30A14E',
    cell4: '#216E39',
  },
};

const LANG_COLORS = {
  JavaScript: '#F1E05A',
  TypeScript: '#3178C6',
  Python: '#3572A5',
  HTML: '#E34C26',
  CSS: '#563D7C',
  Shell: '#89E051',
  PLpgSQL: '#336790',
  SQL: '#336790',
  GDScript: '#355570',
};

export function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function truncateText(text, maxLength = 72) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLength) return clean;
  return clean.slice(0, maxLength - 1).trimEnd() + '…';
}

export function computeLanguageStats(repos) {
  const counts = new Map();
  for (const repo of repos) {
    if (repo.fork || !repo.language) continue;
    const weight = Math.max(1, Number(repo.size) || 1);
    counts.set(repo.language, (counts.get(repo.language) || 0) + weight);
  }
  const total = Array.from(counts.values()).reduce((sum, n) => sum + n, 0);
  if (total === 0) return [];

  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name, weight]) => ({
      name,
      percent: Number(((weight / total) * 100).toFixed(1)),
      color: LANG_COLORS[name] || '#58A6FF',
    }));
}

export function computeAccountStats(user, repos) {
  const ownRepos = repos.filter((r) => !r.fork);
  const totalStars = ownRepos.reduce((sum, r) => sum + (Number(r.stargazers_count) || 0), 0);
  const totalForks = ownRepos.reduce((sum, r) => sum + (Number(r.forks_count) || 0), 0);
  return {
    publicRepos: Number(user?.public_repos ?? ownRepos.length),
    followers: Number(user?.followers ?? 0),
    totalStars,
    totalForks,
  };
}

export function buildBinaryGridFromDays(days, cols = 28, rows = 7) {
  const totalCells = cols * rows;
  const sliced = Array.isArray(days) ? days.slice(-totalCells) : [];
  const padded = new Array(Math.max(0, totalCells - sliced.length)).fill(0).concat(sliced);

  const grid = [];
  for (let c = 0; c < cols; c++) {
    const col = [];
    for (let r = 0; r < rows; r++) {
      const count = Number(padded[c * rows + r]) || 0;
      const level = count === 0 ? 0 : count <= 1 ? 1 : count <= 3 ? 2 : count <= 6 ? 3 : 4;
      col.push({ bit: count > 0 ? '1' : '0', level, count });
    }
    grid.push(col);
  }
  return grid;
}

export function renderStatsSvg(stats, mode = 'dark') {
  const t = THEMES[mode] || THEMES.dark;
  const cards = [
    { label: 'REPOSITÓRIOS', value: stats.publicRepos, color: t.accentSoft },
    { label: 'STARS', value: stats.totalStars, color: t.neon },
    { label: 'FORKS', value: stats.totalForks, color: t.purple },
    { label: 'SEGUIDORES', value: stats.followers, color: t.accent },
  ];

  const items = cards
    .map((c, idx) => {
      const x = 24 + idx * 194;
      return `
  <g transform="translate(${x}, 54)">
    <rect width="178" height="78" rx="8" fill="${t.surface}" stroke="${t.border}" stroke-width="1"/>
    <text x="16" y="28" fill="${t.muted}" font-size="10.5" font-weight="600" letter-spacing="1.2">${escapeXml(c.label)}</text>
    <text x="16" y="60" fill="${c.color}" font-size="28" font-weight="800">${escapeXml(c.value)}</text>
  </g>`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="820" height="156" viewBox="0 0 820 156" role="img" aria-label="Telemetria GitHub de ${escapeXml(GITHUB_USER)}">
  <style>
    text { font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
  </style>
  <rect width="820" height="156" rx="12" fill="${t.bg}" stroke="${t.border}" stroke-width="1"/>
  <text x="24" y="32" fill="${t.text}" font-size="13" font-weight="700">04. telemetria_github("${escapeXml(GITHUB_USER)}")</text>
  <text x="796" y="32" text-anchor="end" fill="${t.neon}" font-size="11" font-weight="600">● LIVE SYNC</text>${items}
</svg>
`;
}

export function renderLangsSvg(langs, mode = 'dark') {
  const t = THEMES[mode] || THEMES.dark;
  const safeLangs = langs.length > 0 ? langs : [{ name: 'JavaScript', percent: 100, color: LANG_COLORS.JavaScript }];
  const barWidth = 772;
  let offset = 0;

  const segments = safeLangs
    .map((lang) => {
      const segW = Math.max(4, Math.round((lang.percent / 100) * barWidth));
      const rect = `<rect x="${24 + offset}" y="52" width="${Math.min(segW, barWidth - offset)}" height="12" fill="${escapeXml(lang.color)}"/>`;
      offset += segW;
      return rect;
    })
    .join('\n  ');

  const legend = safeLangs
    .map((lang, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const x = 24 + col * 260;
      const y = 92 + row * 26;
      return `<g transform="translate(${x}, ${y})">
    <circle cx="6" cy="-4" r="5" fill="${escapeXml(lang.color)}"/>
    <text x="18" y="0" fill="${t.text}" font-size="12" font-weight="600">${escapeXml(lang.name)}</text>
    <text x="170" y="0" fill="${t.muted}" font-size="12">${escapeXml(lang.percent)}%</text>
  </g>`;
    })
    .join('\n  ');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="820" height="148" viewBox="0 0 820 148" role="img" aria-label="Distribuição de linguagens">
  <style>
    text { font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
  </style>
  <rect width="820" height="148" rx="12" fill="${t.bg}" stroke="${t.border}" stroke-width="1"/>
  <text x="24" y="32" fill="${t.text}" font-size="13" font-weight="700">stack_distribution()</text>
  <clipPath id="bar-clip"><rect x="24" y="52" width="${barWidth}" height="12" rx="6"/></clipPath>
  <rect x="24" y="52" width="${barWidth}" height="12" rx="6" fill="${t.barTrack}"/>
  <g clip-path="url(#bar-clip)">
  ${segments}
  </g>
  ${legend}
</svg>
`;
}

export function renderContributionCompilerSvg(days, totalContributions, mode = 'dark') {
  const t = THEMES[mode] || THEMES.dark;
  const cols = 28;
  const rows = 7;
  const grid = buildBinaryGridFromDays(days, cols, rows);
  const cellW = 26;
  const cellH = 20;
  const startX = 46;
  const startY = 58;

  const levelColor = [t.muted, t.cell1, t.cell2, t.cell3, t.cell4];
  const cells = [];

  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      const cell = grid[c][r];
      const x = startX + c * cellW;
      const y = startY + r * cellH;
      const opacity = cell.level === 0 ? '0.28' : '0.96';
      cells.push(
        `<text x="${x}" y="${y}" fill="${levelColor[cell.level]}" opacity="${opacity}" font-size="13" font-weight="${cell.level > 0 ? '700' : '400'}">${cell.bit}</text>`
      );
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="820" height="248" viewBox="0 0 820 248" role="img" aria-label="Compilador de contribuições binário">
  <style>
    text { font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
    .scan-beam {
      animation: scanMove 6s linear infinite;
    }
    .progress-fill {
      animation: compileBar 6s ease-in-out infinite;
    }
    @keyframes scanMove {
      0% { transform: translateX(0px); opacity: 0.25; }
      10% { opacity: 0.9; }
      90% { opacity: 0.9; }
      100% { transform: translateX(728px); opacity: 0.25; }
    }
    @keyframes compileBar {
      0% { width: 12px; }
      75% { width: 220px; }
      100% { width: 220px; }
    }
    @media (prefers-reduced-motion: reduce) {
      .scan-beam { animation: none; opacity: 0; }
      .progress-fill { animation: none; width: 220px; }
    }
  </style>
  <rect width="820" height="248" rx="12" fill="${t.bg}" stroke="${t.border}" stroke-width="1"/>
  <text x="24" y="30" fill="${t.text}" font-size="13" font-weight="700">05. compilador_de_codigo() — matriz binária (últimas 28 semanas)</text>
  <text x="796" y="30" text-anchor="end" fill="${t.muted}" font-size="11">${escapeXml(totalContributions)} contribuições</text>
  <rect x="24" y="42" width="772" height="154" rx="8" fill="${t.surface}" stroke="${t.border}" stroke-width="1"/>
  <g>${cells.join('')}</g>
  <rect class="scan-beam" x="40" y="46" width="3" height="146" fill="${t.neon}" rx="1.5"/>
  <text x="24" y="224" fill="${t.muted}" font-size="11.5">compilando...</text>
  <rect x="130" y="214" width="220" height="10" rx="5" fill="${t.barTrack}"/>
  <rect class="progress-fill" x="130" y="214" width="220" height="10" rx="5" fill="${t.neon}"/>
  <text x="366" y="224" fill="${t.neon}" font-size="12" font-weight="700">✔ build ok</text>
  <text x="796" y="224" text-anchor="end" fill="${t.muted}" font-size="10.5">0 = idle · 1 = commit</text>
</svg>
`;
}

export function renderFeaturedProjectsSvg(repos, mode = 'dark') {
  const t = THEMES[mode] || THEMES.dark;
  const featured = repos
    .filter((r) => !r.fork && r.name.toLowerCase() !== GITHUB_USER.toLowerCase())
    .sort((a, b) => (b.stargazers_count - a.stargazers_count) || new Date(b.pushed_at) - new Date(a.pushed_at))
    .slice(0, 4);

  const cards = featured
    .map((repo, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 24 + col * 394;
      const y = 52 + row * 96;
      const lang = repo.language || 'Code';
      const langColor = LANG_COLORS[lang] || t.accentSoft;
      return `
  <g transform="translate(${x}, ${y})">
    <rect width="378" height="82" rx="8" fill="${t.surface}" stroke="${t.border}" stroke-width="1"/>
    <text x="16" y="26" fill="${t.accentSoft}" font-size="13.5" font-weight="700">${escapeXml(truncateText(repo.name, 30))}</text>
    <text x="362" y="26" text-anchor="end" fill="${t.muted}" font-size="11.5">★ ${escapeXml(repo.stargazers_count || 0)}</text>
    <text x="16" y="48" fill="${t.muted}" font-size="11">${escapeXml(truncateText(repo.description || 'Projeto de engenharia de software & IA.', 54))}</text>
    <circle cx="21" cy="66" r="4.5" fill="${escapeXml(langColor)}"/>
    <text x="32" y="70" fill="${t.text}" font-size="11">${escapeXml(lang)}</text>
  </g>`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="820" height="252" viewBox="0 0 820 252" role="img" aria-label="Projetos em destaque">
  <style>
    text { font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
  </style>
  <rect width="820" height="252" rx="12" fill="${t.bg}" stroke="${t.border}" stroke-width="1"/>
  <text x="24" y="32" fill="${t.text}" font-size="13" font-weight="700">03. projetos_em_destaque()</text>
  <text x="796" y="32" text-anchor="end" fill="${t.muted}" font-size="11">github.com/${escapeXml(GITHUB_USER)}</text>${cards}
</svg>
`;
}

async function fetchGitHubData(username, token) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'yuremarketing-profile-generator',
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const [userRes, reposRes] = await Promise.all([
    fetch(`https://api.github.com/users/${username}`, { headers }),
    fetch(`https://api.github.com/users/${username}/repos?per_page=100&sort=pushed`, { headers }),
  ]);

  if (!userRes.ok) throw new Error(`GitHub user API error: ${userRes.status}`);
  if (!reposRes.ok) throw new Error(`GitHub repos API error: ${reposRes.status}`);

  const user = await userRes.json();
  const repos = await reposRes.json();

  let days = [];
  let totalContributions = 0;

  if (token) {
    try {
      const gqlRes = await fetch('https://api.github.com/graphql', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: `query($login: String!) {
            user(login: $login) {
              contributionsCollection {
                contributionCalendar {
                  totalContributions
                  weeks { contributionDays { contributionCount } }
                }
              }
            }
          }`,
          variables: { login: username },
        }),
      });
      if (gqlRes.ok) {
        const gql = await gqlRes.json();
        const cal = gql?.data?.user?.contributionsCollection?.contributionCalendar;
        if (cal?.weeks) {
          totalContributions = Number(cal.totalContributions) || 0;
          days = cal.weeks.flatMap((w) => w.contributionDays.map((d) => Number(d.contributionCount) || 0));
        }
      }
    } catch {
      // fallback para REST abaixo
    }
  }

  if (days.length === 0) {
    try {
      const evRes = await fetch(`https://api.github.com/users/${username}/events/public?per_page=100`, { headers });
      if (evRes.ok) {
        const events = await evRes.json();
        const byDay = new Map();
        for (const ev of events) {
          const day = String(ev.created_at || '').slice(0, 10);
          if (day) byDay.set(day, (byDay.get(day) || 0) + 1);
        }
        const now = new Date();
        for (let i = 195; i >= 0; i--) {
          const d = new Date(now.getTime() - i * 86400000).toISOString().slice(0, 10);
          const count = byDay.get(d) || 0;
          days.push(count);
          totalContributions += count;
        }
      }
    } catch {
      // mantém fallback vazio
    }
  }

  return { user, repos, days, totalContributions };
}

export async function generateAll() {
  const token = process.env.GITHUB_TOKEN || '';
  const { user, repos, days, totalContributions } = await fetchGitHubData(GITHUB_USER, token);

  const stats = computeAccountStats(user, repos);
  const langs = computeLanguageStats(repos);

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  for (const mode of ['dark', 'light']) {
    fs.writeFileSync(path.join(OUTPUT_DIR, `stats-${mode}.svg`), renderStatsSvg(stats, mode), 'utf-8');
    fs.writeFileSync(path.join(OUTPUT_DIR, `langs-${mode}.svg`), renderLangsSvg(langs, mode), 'utf-8');
    fs.writeFileSync(
      path.join(OUTPUT_DIR, `code-contribution-graph-${mode}.svg`),
      renderContributionCompilerSvg(days, totalContributions, mode),
      'utf-8'
    );
    fs.writeFileSync(
      path.join(OUTPUT_DIR, `projects-${mode}.svg`),
      renderFeaturedProjectsSvg(repos, mode),
      'utf-8'
    );
  }

  console.log(`Generated 8 SVGs in ${OUTPUT_DIR} for ${GITHUB_USER}`);
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  generateAll().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
