// Renders results.json as the HTML report, the GitHub job summary and the Scalar page.

const escape = (value) =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const percent = (variant) => (variant.total ? Math.round((variant.passed / variant.total) * 100) : 0);

function byGroup(cases) {
  const groups = new Map();
  for (const testCase of cases) {
    if (!groups.has(testCase.group)) groups.set(testCase.group, []);
    groups.get(testCase.group).push(testCase);
  }
  return groups;
}

const scoreText = (score) => (score ? `${score.passed}/${score.total}` : "–");
const ratio = (score) => (score && score.total ? score.passed / score.total : 0);

function scoreCell(score) {
  if (!score) return `<td class="na">–</td>`;
  const value = ratio(score);
  const tone = value >= 0.9 ? "good" : value >= 0.7 ? "mid" : "bad";
  const warn = score.setupErrors.length ? ` <span title="${escape(score.setupErrors.join("\n"))}">⚠️</span>` : "";
  return `<td class="score-cell ${tone}">${scoreText(score)}${warn}</td>`;
}

function matrix(results, generator) {
  const { variants } = results;
  const header = variants.map((variant) => `<th>${escape(variant.label)}</th>`).join("");
  const scores = variants.map((variant) => scoreCell(results.scores[generator.id]?.[variant.id])).join("");

  const rows = [...byGroup(results.cases)]
    .map(([group, groupCases]) => {
      const groupRow = `<tr class="group"><th colspan="${variants.length + 1}">${escape(group)}</th></tr>`;
      const caseRows = groupCases
        .map((testCase) => {
          const cells = variants
            .map((variant) => {
              const result = testCase.results[`${generator.id}|${variant.id}`];
              if (!result) return `<td class="na">–</td>`;
              if (result.skip) return `<td class="na" title="Generator nie eksportuje tego jako typu">n/d</td>`;
              if (result.pass) return `<td class="pass" title="${escape(result.actual)}">✅</td>`;
              return `<td class="fail"><details><summary>❌</summary><code>${escape(result.actual)}</code></details></td>`;
            })
            .join("");
          const note = testCase.note ? `<small>${escape(testCase.note)}</small>` : "";
          return `<tr><th scope="row"><span class="title">${escape(testCase.title)}</span><code class="expected">${escape(
            testCase.expected,
          )}</code>${note}</th>${cells}</tr>`;
        })
        .join("");
      return groupRow + caseRows;
    })
    .join("");

  return `<div class="table-wrap"><table>
    <thead><tr><th>Przypadek / oczekiwany typ</th>${header}</tr><tr class="scores-row"><th>Wynik</th>${scores}</tr></thead>
    <tbody>${rows}</tbody>
  </table></div>`;
}

export function renderHtml(results) {
  const { variants, generators } = results;

  const summaryHeader = variants.map((variant) => `<th title="${escape(variant.description)}">${escape(variant.label)}</th>`).join("");
  const summaryRows = generators
    .map(
      (generator) =>
        `<tr><th scope="row"><span class="title">${escape(generator.label)}</span><small>${escape(generator.version)}</small></th>${variants
          .map((variant) => scoreCell(results.scores[generator.id]?.[variant.id]))
          .join("")}</tr>`,
    )
    .join("");

  const variantList = variants
    .map(
      (variant) =>
        `<li><b>${escape(variant.label)}</b> <span class="tag">OpenAPI ${escape(variant.openapi)}</span> <a href="specs/${encodeURIComponent(
          variant.id,
        )}.json">spec</a><br><small>${escape(variant.description)}</small></li>`,
    )
    .join("");

  const generatorSections = generators
    .map((generator, index) => {
      const types = variants
        .map((variant) => {
          const name = `${generator.id}--${variant.id}`;
          return `<a href="types/${encodeURIComponent(name)}.ts.txt">${escape(variant.label)}</a>`;
        })
        .join(" · ");
      return `<details class="generator"${index === 0 ? " open" : ""}>
        <summary><b>${escape(generator.label)}</b> <small>${escape(generator.version)}</small></summary>
        <p class="desc">${escape(generator.description)}</p>
        <p class="links">Wygenerowane typy: ${types}</p>
        ${matrix(results, generator)}
      </details>`;
    })
    .join("");

  return `<!doctype html>
<html lang="pl">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>OpenAPI → TypeScript benchmark</title>
<style>
  :root { color-scheme: light dark; --bg: #fff; --fg: #1d1d1f; --muted: #6b6b70; --line: #e3e3e8; --card: #f6f6f8; --pass: #e7f6ec; --fail: #fdeceb; --mid: #fff4d6; --accent: #3b5bdb; }
  @media (prefers-color-scheme: dark) { :root { --bg: #111114; --fg: #ececf0; --muted: #9a9aa3; --line: #2a2a31; --card: #1a1a1f; --pass: #15301f; --fail: #3a1c1b; --mid: #3a3115; --accent: #8ea2ff; } }
  * { box-sizing: border-box; }
  body { margin: 0; font: 15px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; background: var(--bg); color: var(--fg); }
  main { max-width: 1280px; margin: 0 auto; padding: 24px 16px 64px; }
  h1 { font-size: 1.5rem; margin: 0 0 4px; }
  h2 { font-size: 1.1rem; margin: 28px 0 10px; }
  .meta { color: var(--muted); margin: 0 0 16px; font-size: .9rem; }
  a { color: var(--accent); }
  .tag { background: var(--line); border-radius: 6px; padding: 0 6px; font-size: .75rem; }
  ul.variants { padding-left: 18px; font-size: .9rem; }
  ul.variants li { margin-bottom: 6px; }
  .desc { color: var(--muted); font-size: .85rem; margin: 6px 0; }
  .links { font-size: .85rem; margin: 0 0 10px; }
  details.generator { border: 1px solid var(--line); border-radius: 12px; padding: 10px 12px; margin-bottom: 12px; }
  details.generator > summary { font-size: 1rem; }
  .table-wrap { overflow-x: auto; border: 1px solid var(--line); border-radius: 12px; }
  table { border-collapse: collapse; width: 100%; min-width: 760px; }
  th, td { border-bottom: 1px solid var(--line); padding: 8px 10px; vertical-align: top; text-align: left; }
  thead th { position: sticky; top: 0; background: var(--bg); font-size: .8rem; }
  tbody th[scope=row], table.summary th[scope=row] { position: sticky; left: 0; background: var(--bg); font-weight: normal; min-width: 220px; max-width: 320px; }
  .title { display: block; font-weight: 600; }
  .expected { display: block; font-size: .78rem; color: var(--muted); }
  small { display: block; color: var(--muted); font-size: .75rem; margin-top: 2px; }
  tr.group th { background: var(--card); font-size: .85rem; position: static; }
  td { text-align: center; }
  td.pass { background: var(--pass); }
  td.fail { background: var(--fail); }
  td.na { color: var(--muted); font-size: .8rem; }
  td.score-cell { font-weight: 650; font-variant-numeric: tabular-nums; }
  td.good { background: var(--pass); } td.mid { background: var(--mid); } td.bad { background: var(--fail); }
  tr.scores-row th, tr.scores-row td { font-size: .85rem; }
  td.fail code { display: block; text-align: left; font-size: .75rem; white-space: pre-wrap; word-break: break-word; margin-top: 4px; }
  summary { cursor: pointer; }
</style>
</head>
<body>
<main>
  <h1>OpenAPI → TypeScript benchmark</h1>
  <p class="meta">TypeScript ${escape(results.typescript)} · ${escape(
    new Date(results.generatedAt).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw" }),
  )} · <a href="scalar.html">Scalar (wszystkie warianty)</a></p>

  <h2>Wyniki: generator TS × konfiguracja .NET</h2>
  <div class="table-wrap"><table class="summary">
    <thead><tr><th>Generator</th>${summaryHeader}</tr></thead>
    <tbody>${summaryRows}</tbody>
  </table></div>
  <p class="meta">Liczone są tylko przypadki, które generator w ogóle wystawia jako typ (pozostałe: n/d).</p>

  <h2>Warianty .NET</h2>
  <ul class="variants">${variantList}</ul>

  <h2>Szczegóły per generator</h2>
  <p class="meta">✅ wygenerowany typ jest identyczny z oczekiwanym (łącznie z <code>?</code> i <code>| null</code>). ❌ kliknij, żeby zobaczyć, co faktycznie wyszło.</p>
  ${generatorSections}
</main>
</body>
</html>
`;
}

export function renderMarkdown(results) {
  const { variants, generators } = results;
  const lines = [
    "## OpenAPI → TypeScript benchmark",
    "",
    `TypeScript ${results.typescript}`,
    "",
    `| Generator | ${variants.map((variant) => variant.label).join(" | ")} |`,
    `|---|${variants.map(() => ":---:").join("|")}|`,
    ...generators.map(
      (generator) =>
        `| **${generator.label}** ${generator.version} | ${variants
          .map((variant) => {
            const score = results.scores[generator.id]?.[variant.id];
            return score ? `${scoreText(score)}${score.setupErrors.length ? " ⚠️" : ""}` : "–";
          })
          .join(" | ")} |`,
    ),
    "",
    "Szczegóły (każdy przypadek, wygenerowane typy, Scalar): raport HTML w artefakcie `benchmark-report` albo na GitHub Pages.",
    "",
  ];
  return lines.join("\n");
}

export function renderScalar(results) {
  const sources = results.variants.map((variant, index) => ({
    title: variant.label,
    slug: variant.id,
    url: `specs/${variant.id}.json`,
    default: index === 0,
  }));

  return `<!doctype html>
<html lang="pl">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>OpenAPI benchmark · Scalar</title>
</head>
<body>
<div id="app"></div>
<script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference@1.87.1"></script>
<script>
  Scalar.createApiReference("#app", { sources: ${JSON.stringify(sources)} });
</script>
</body>
</html>
`;
}
