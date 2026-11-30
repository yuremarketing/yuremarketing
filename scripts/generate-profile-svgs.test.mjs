import test from 'node:test';
import assert from 'node:assert/strict';
import {
  escapeXml,
  truncateText,
  computeLanguageStats,
  computeAccountStats,
  buildBinaryGridFromDays,
  renderStatsSvg,
  renderLangsSvg,
  renderContributionCompilerSvg,
  renderFeaturedProjectsSvg,
} from './generate-profile-svgs.mjs';

test('escapeXml neutraliza caracteres especiais XML/SVG contra XSS', () => {
  assert.equal(escapeXml('<script>alert("x") & \'y\'</script>'), '&lt;script&gt;alert(&quot;x&quot;) &amp; &apos;y&apos;&lt;/script&gt;');
});

test('truncateText limita texto mantendo reticências limpas', () => {
  assert.equal(truncateText('Curto', 20), 'Curto');
  assert.equal(truncateText('Texto muito longo para caber no card', 15), 'Texto muito lo…');
});

test('computeLanguageStats ignora forks e soma percentuais corretamente', () => {
  const langs = computeLanguageStats([
    { fork: false, language: 'JavaScript', size: 60 },
    { fork: false, language: 'Python', size: 40 },
    { fork: true, language: 'Rust', size: 999 },
  ]);
  assert.equal(langs.length, 2);
  assert.equal(langs[0].name, 'JavaScript');
  assert.equal(langs[0].percent, 60);
  assert.equal(langs[1].name, 'Python');
  assert.equal(langs[1].percent, 40);
});

test('computeAccountStats soma stars e forks apenas de repos próprios', () => {
  const stats = computeAccountStats(
    { public_repos: 12, followers: 8 },
    [
      { fork: false, stargazers_count: 5, forks_count: 2 },
      { fork: false, stargazers_count: 3, forks_count: 1 },
      { fork: true, stargazers_count: 99, forks_count: 50 },
    ]
  );
  assert.deepEqual(stats, { publicRepos: 12, followers: 8, totalStars: 8, totalForks: 3 });
});

test('buildBinaryGridFromDays gera matriz 28x7 de 0/1 com níveis válidos', () => {
  const grid = buildBinaryGridFromDays([0, 1, 4, 8]);
  assert.equal(grid.length, 28);
  assert.equal(grid[0].length, 7);
  const lastCol = grid[27];
  assert.equal(lastCol[6].bit, '1');
  assert.equal(lastCol[6].level, 4);
  assert.equal(lastCol[3].bit, '0');
});

test('renderizadores geram SVG bem-formado nos temas dark e light e escapam nomes maliciosos', () => {
  const repos = [
    {
      name: 'proj-<img/onerror=1>',
      description: 'Desc & "quote"',
      language: 'JavaScript',
      stargazers_count: 4,
      forks_count: 1,
      fork: false,
      pushed_at: '2026-11-25T10:00:00Z',
    },
  ];
  for (const mode of ['dark', 'light']) {
    const s = renderStatsSvg({ publicRepos: 10, followers: 5, totalStars: 4, totalForks: 1 }, mode);
    const l = renderLangsSvg([{ name: 'JavaScript', percent: 100, color: '#F1E05A' }], mode);
    const c = renderContributionCompilerSvg([0, 2, 5, 1], 8, mode);
    const p = renderFeaturedProjectsSvg(repos, mode);

    for (const svg of [s, l, c, p]) {
      assert.ok(svg.startsWith('<svg '));
      assert.ok(svg.trimEnd().endsWith('</svg>'));
    }
    assert.ok(c.includes('prefers-reduced-motion: reduce'));
    assert.ok(c.includes('build ok'));
    assert.ok(!p.includes('<img/onerror=1>'));
    assert.ok(p.includes('&lt;img/onerror=1&gt;'));
  }
});
