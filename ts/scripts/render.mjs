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

export function renderHtml(results) {
  const { variants } = results;
  const groups = byGroup(results.cases);

  const scoreCards = variants
    .map(
      (variant) => `
      <article class="score">
        <h3>${escape(variant.label)}</h3>
        <p class="pct ${percent(variant) === 100 ? "full" : ""}">${variant.passed}/${variant.total}</p>
        <p class="desc">${escape(variant.description)}</p>
        <p class="links">
          <span class="tag">OpenAPI ${escape(variant.openapi)}</span>
          <a href="scalar.html">Scalar</a>
          <a href="specs/${encodeURIComponent(variant.id)}.json">spec</a>
          <a href="types/${encodeURIComponent(variant.id)}.ts.txt">typy</a>
          <a href="types/${encodeURIComponent(variant.id)}.ts" download>.ts</a>
        </p>
        ${
          variant.setupErrors.length
            ? `<details class="errors"><summary>${variant.setupErrors.length} błędów generowania</summary><pre>${escape(
                variant.setupErrors.join("\n"),
              )}</pre></details>`
            : ""
        }
      </article>`,
    )
    .join("");

  const header = variants.map((variant) => `<th>${escape(variant.label)}</th>`).join("");

  const rows = [...groups]
    .map(([group, groupCases]) => {
      const groupRow = `<tr class="group"><th colspan="${variants.length + 1}">${escape(group)}</th></tr>`;
      const caseRows = groupCases
        .map((testCase) => {
          const cells = variants
            .map((variant) => {
              const result = testCase.results[variant.id];
              if (!result) return `<td class="na">–</td>`;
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

  return `<!doctype html>
<html lang="pl">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>OpenAPI → TypeScript benchmark</title>
<style>
  :root { color-scheme: light dark; --bg: #fff; --fg: #1d1d1f; --muted: #6b6b70; --line: #e3e3e8; --card: #f6f6f8; --pass: #e7f6ec; --fail: #fdeceb; --accent: #3b5bdb; }
  @media (prefers-color-scheme: dark) { :root { --bg: #111114; --fg: #ececf0; --muted: #9a9aa3; --line: #2a2a31; --card: #1a1a1f; --pass: #15301f; --fail: #3a1c1b; --accent: #8ea2ff; } }
  * { box-sizing: border-box; }
  body { margin: 0; font: 15px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; background: var(--bg); color: var(--fg); }
  main { max-width: 1200px; margin: 0 auto; padding: 24px 16px 64px; }
  h1 { font-size: 1.5rem; margin: 0 0 4px; }
  .meta { color: var(--muted); margin: 0 0 20px; font-size: .9rem; }
  a { color: var(--accent); }
  .scores { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 12px; margin-bottom: 28px; }
  .score { background: var(--card); border-radius: 12px; padding: 14px; }
  .score h3 { margin: 0; font-size: .95rem; }
  .pct { font-size: 1.6rem; font-weight: 650; margin: 4px 0; font-variant-numeric: tabular-nums; }
  .pct.full { color: #2f9e44; }
  .desc { color: var(--muted); font-size: .8rem; margin: 0 0 8px; }
  .links { display: flex; flex-wrap: wrap; gap: 8px; font-size: .85rem; margin: 0; align-items: center; }
  .tag { background: var(--line); border-radius: 6px; padding: 0 6px; font-size: .75rem; }
  .errors pre { white-space: pre-wrap; font-size: .75rem; }
  .table-wrap { overflow-x: auto; border: 1px solid var(--line); border-radius: 12px; }
  table { border-collapse: collapse; width: 100%; min-width: 760px; }
  th, td { border-bottom: 1px solid var(--line); padding: 8px 10px; vertical-align: top; text-align: left; }
  thead th { position: sticky; top: 0; background: var(--bg); font-size: .8rem; }
  tbody th[scope=row] { position: sticky; left: 0; background: var(--bg); font-weight: normal; min-width: 240px; max-width: 320px; }
  .title { display: block; font-weight: 600; }
  .expected { display: block; font-size: .78rem; color: var(--muted); }
  small { display: block; color: var(--muted); font-size: .75rem; margin-top: 2px; }
  tr.group th { background: var(--card); font-size: .85rem; position: static; }
  td { text-align: center; }
  td.pass { background: var(--pass); }
  td.fail { background: var(--fail); }
  td.fail code { display: block; text-align: left; font-size: .75rem; white-space: pre-wrap; word-break: break-word; margin-top: 4px; }
  summary { cursor: pointer; }
</style>
</head>
<body>
<main>
  <h1>OpenAPI → TypeScript benchmark</h1>
  <p class="meta">${escape(results.generator)} · TypeScript ${escape(results.typescript)} · ${escape(
    new Date(results.generatedAt).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw" }),
  )} · <a href="scalar.html">Scalar (wszystkie warianty)</a></p>
  <section class="scores">${scoreCards}</section>
  <p class="meta">✅ wygenerowany typ jest identyczny z oczekiwanym (łącznie z <code>?</code> i <code>| null</code>). ❌ kliknij, żeby zobaczyć, co faktycznie wyszło.</p>
  <div class="table-wrap">
    <table>
      <thead><tr><th>Przypadek / oczekiwany typ</th>${header}</tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>
</main>
</body>
</html>
`;
}

export function renderMarkdown(results) {
  const { variants } = results;
  const lines = [
    "## OpenAPI → TypeScript benchmark",
    "",
    `${results.generator} · TypeScript ${results.typescript}`,
    "",
    "| Wariant | OpenAPI | Wynik |",
    "|---|---|---|",
    ...variants.map(
      (variant) =>
        `| ${variant.label} | ${variant.openapi} | **${variant.passed}/${variant.total}**${
          variant.setupErrors.length ? ` ⚠️ ${variant.setupErrors.length} błędów generowania` : ""
        } |`,
    ),
    "",
  ];

  for (const [group, groupCases] of byGroup(results.cases)) {
    lines.push(`<details><summary><b>${group}</b></summary>`, "");
    lines.push(`| Przypadek | ${variants.map((variant) => variant.label).join(" | ")} |`);
    lines.push(`|---|${variants.map(() => ":---:").join("|")}|`);
    for (const testCase of groupCases) {
      const cells = variants.map((variant) => (testCase.results[variant.id]?.pass ? "✅" : "❌"));
      lines.push(`| \`${testCase.title}\` | ${cells.join(" | ")} |`);
    }
    lines.push("", "</details>", "");
  }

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
