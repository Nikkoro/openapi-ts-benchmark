// Generates TypeScript types from every spec with openapi-typescript, checks each case with the
// TypeScript compiler and writes the report site (matrix + Scalar + raw specs and types).
//
// Usage: node scripts/run.mjs [specs-dir] [out-dir]
//   specs-dir defaults to ../specs, out-dir to ./out
//
// Exits with 1 only if the pipeline itself breaks; failing cases are results, not errors.

import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import openapiTS, { astToString } from "openapi-typescript";
import ts from "typescript";
import { cases, prelude, variants as knownVariants } from "../cases.mjs";
import { renderHtml, renderMarkdown, renderScalar } from "./render.mjs";

const tsRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const specsDir = path.resolve(process.argv[2] ?? path.join(tsRoot, "..", "specs"));
const outDir = path.resolve(process.argv[3] ?? path.join(tsRoot, "out"));
const workDir = path.join(outDir, "work");
const siteDir = path.join(outDir, "site");

const generatorVersion = JSON.parse(
  await readFile(path.join(tsRoot, "node_modules", "openapi-typescript", "package.json"), "utf8"),
).version;

const specFiles = (await readdir(specsDir)).filter((file) => file.endsWith(".json")).sort();
if (specFiles.length === 0) {
  console.error(`No *.json specs in ${specsDir}. Run ./scripts/dump-specs.sh first.`);
  process.exit(1);
}

const variants = orderVariants(specFiles.map((file) => path.basename(file, ".json")));

await rm(outDir, { recursive: true, force: true });
await mkdir(path.join(siteDir, "specs"), { recursive: true });
await mkdir(path.join(siteDir, "types"), { recursive: true });

const results = {
  generatedAt: new Date().toISOString(),
  generator: `openapi-typescript ${generatorVersion}`,
  typescript: ts.version,
  variants: [],
  cases: cases.map(({ id, group, title, expected, note }) => ({ id, group, title, expected, note, results: {} })),
};

for (const variant of variants) {
  console.log(`\n▶ ${variant.id}`);
  const specPath = path.join(specsDir, `${variant.id}.json`);
  const spec = JSON.parse(await readFile(specPath, "utf8"));
  await cp(specPath, path.join(siteDir, "specs", `${variant.id}.json`));

  const variantResult = {
    ...variant,
    openapi: spec.openapi ?? spec.swagger ?? "?",
    setupErrors: [],
    passed: 0,
    total: cases.length,
  };
  results.variants.push(variantResult);

  let schemaSource;
  try {
    schemaSource = astToString(await openapiTS(pathToFileURL(specPath)));
  } catch (error) {
    variantResult.setupErrors.push(`openapi-typescript failed: ${error.message}`);
    for (const testCase of results.cases) {
      testCase.results[variant.id] = { pass: false, actual: "(brak typów)" };
    }
    console.log(`  generation failed: ${error.message}`);
    continue;
  }

  const dir = path.join(workDir, variant.id);
  await mkdir(dir, { recursive: true });
  const schemaFile = path.join(dir, "schema.ts");
  await writeFile(schemaFile, schemaSource);
  await writeFile(path.join(siteDir, "types", `${variant.id}.ts`), schemaSource);
  // GitHub Pages serves .ts as video/mp2t, so the browser-viewable copy is plain text.
  await writeFile(path.join(siteDir, "types", `${variant.id}.ts.txt`), schemaSource);

  const { source, caseLines, preludeLines } = buildAssertions();
  const assertionsFile = path.join(dir, "assertions.ts");
  await writeFile(assertionsFile, source);

  const { diagnostics, actualTypes } = check(assertionsFile, cases.length);

  const failedLines = new Set();
  for (const diagnostic of diagnostics) {
    const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n");
    if (!diagnostic.file) {
      variantResult.setupErrors.push(message);
      continue;
    }

    const fileName = path.resolve(diagnostic.file.fileName);
    const { line } = diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start ?? 0);
    if (fileName === path.resolve(assertionsFile) && !(line >= preludeLines.start && line <= preludeLines.end)) {
      failedLines.add(line);
    } else {
      variantResult.setupErrors.push(`${path.basename(fileName)}:${line + 1} ${message}`);
    }
  }

  cases.forEach((_, index) => {
    const pass = !failedLines.has(caseLines[index]);
    if (pass) variantResult.passed++;
    results.cases[index].results[variant.id] = { pass, actual: actualTypes[index] };
  });

  console.log(`  ${variantResult.passed}/${variantResult.total} passed, ${variantResult.setupErrors.length} setup errors`);
  for (const error of variantResult.setupErrors) console.log(`  ! ${error}`);
  for (const testCase of results.cases) {
    const result = testCase.results[variant.id];
    if (!result.pass) console.log(`  ✗ ${testCase.id}: ${result.actual}`);
  }
}

await writeFile(path.join(outDir, "results.json"), JSON.stringify(results, null, 2));
await writeFile(path.join(outDir, "summary.md"), renderMarkdown(results));
await writeFile(path.join(siteDir, "index.html"), renderHtml(results));
await writeFile(path.join(siteDir, "scalar.html"), renderScalar(results));
console.log(`\nReport: ${path.join(siteDir, "index.html")}`);

function orderVariants(ids) {
  const known = knownVariants.filter((variant) => ids.includes(variant.id));
  const unknown = ids
    .filter((id) => !knownVariants.some((variant) => variant.id === id))
    .map((id) => ({ id, label: id, description: "" }));
  return [...known, ...unknown];
}

/** One type alias per case on a single line, so a diagnostic's line tells which case failed. */
function buildAssertions() {
  const lines = [
    `import type { paths } from "./schema";`,
    `type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;`,
    `type Assert<T extends true> = T;`,
  ];

  const preludeStart = lines.length;
  lines.push(...prelude.trim().split("\n"));
  const preludeEnd = lines.length - 1;

  const caseLines = [];
  cases.forEach((testCase, index) => {
    lines.push(`// ${testCase.id}`);
    caseLines.push(lines.length);
    lines.push(`export type Case${index} = Assert<Equal<${testCase.subject}, ${testCase.expected}>>;`);
    lines.push(`export type Actual${index} = ${testCase.subject};`);
  });

  return { source: lines.join("\n") + "\n", caseLines, preludeLines: { start: preludeStart, end: preludeEnd } };
}

function check(fileName, caseCount) {
  const program = ts.createProgram([fileName], {
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
  });
  const checker = program.getTypeChecker();
  const sourceFile = program.getSourceFile(fileName);

  const actualTypes = new Array(caseCount).fill("?");
  for (const statement of sourceFile.statements) {
    if (!ts.isTypeAliasDeclaration(statement)) continue;
    const match = /^Actual(\d+)$/.exec(statement.name.text);
    if (!match) continue;
    actualTypes[Number(match[1])] = show(checker, checker.getTypeAtLocation(statement.name), statement);
  }

  return { diagnostics: ts.getPreEmitDiagnostics(program), actualTypes };
}

/** Prints a type for the report: object types one level deep, everything else as the compiler writes it. */
function show(checker, type, node) {
  const flags = ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.InTypeAlias;
  const print = (t) => checker.typeToString(t, node, flags).replace(/import\("[^"]*"\)\./g, "");

  if (type.isUnion() && !(type.flags & ts.TypeFlags.Boolean)) {
    const parts = type.types.map((part) => show(checker, part, node));
    return [...new Set(parts)].join(" | ");
  }

  const isPlainObject =
    type.flags & ts.TypeFlags.Object &&
    !checker.isArrayType(type) &&
    type.getCallSignatures().length === 0 &&
    checker.getIndexInfosOfType(type).length === 0;

  if (!isPlainObject) {
    return print(type);
  }

  const members = checker.getPropertiesOfType(type).map((property) => {
    const optional = property.flags & ts.SymbolFlags.Optional ? "?" : "";
    return `${property.name}${optional}: ${print(checker.getTypeOfSymbolAtLocation(property, node))}`;
  });
  return members.length ? `{ ${members.join("; ")} }` : "{}";
}
