// Runs every TypeScript generator on every spec, checks each case with the TypeScript compiler
// and writes the report site (matrix per generator + Scalar + raw specs and generated types).
//
// Usage: node scripts/run.mjs [specs-dir] [out-dir]
//   specs-dir defaults to ../specs, out-dir to ./out
//   BENCH_GENERATORS=hey-api,kubb limits the run to some generators.
//
// Exits with 1 only if the pipeline itself breaks; failing cases are results, not errors.

import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { buildPrelude, cases, operations, variants as knownVariants } from "../cases.mjs";
import { describeGenerators, generators as allGenerators } from "../generators/index.mjs";
import { renderHtml, renderMarkdown, renderScalar } from "./render.mjs";

const tsRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const specsDir = path.resolve(process.argv[2] ?? path.join(tsRoot, "..", "specs"));
const outDir = path.resolve(process.argv[3] ?? path.join(tsRoot, "out"));
const workDir = path.join(outDir, "work");
const siteDir = path.join(outDir, "site");

const only = process.env.BENCH_GENERATORS?.split(",").map((id) => id.trim()).filter(Boolean);
const generators = only ? allGenerators.filter((generator) => only.includes(generator.id)) : allGenerators;

const specFiles = (await readdir(specsDir)).filter((file) => file.endsWith(".json")).sort();
if (specFiles.length === 0) {
  console.error(`No *.json specs in ${specsDir}. Run ./scripts/dump-specs.sh first.`);
  process.exit(1);
}

const variants = orderVariants(specFiles.map((file) => path.basename(file, ".json")));

await rm(outDir, { recursive: true, force: true });
await mkdir(path.join(siteDir, "specs"), { recursive: true });
await mkdir(path.join(siteDir, "types"), { recursive: true });

const generatorInfo = (await describeGenerators()).filter((info) => generators.some((generator) => generator.id === info.id));

const results = {
  generatedAt: new Date().toISOString(),
  typescript: ts.version,
  generators: generatorInfo,
  variants: [],
  scores: {},
  cases: cases.map(({ id, group, title, expected, note }) => ({ id, group, title, expected, note, results: {} })),
};

for (const variant of variants) {
  const specPath = path.join(specsDir, `${variant.id}.json`);
  const spec = JSON.parse(await readFile(specPath, "utf8"));
  await cp(specPath, path.join(siteDir, "specs", `${variant.id}.json`));
  results.variants.push({ ...variant, openapi: spec.openapi ?? spec.swagger ?? "?" });
}

for (const generator of generators) {
  results.scores[generator.id] = {};

  for (const variant of results.variants) {
    const key = `${generator.id}|${variant.id}`;
    console.log(`\n▶ ${generator.id} × ${variant.id}`);
    const specPath = path.join(specsDir, `${variant.id}.json`);
    const spec = JSON.parse(await readFile(specPath, "utf8"));
    const dir = path.join(workDir, generator.id, variant.id);
    await mkdir(dir, { recursive: true });

    const unsupported = (id) => generator.unsupported.some((pattern) => pattern.test(id));
    const score = { passed: 0, total: cases.filter((testCase) => !unsupported(testCase.id)).length, setupErrors: [] };
    results.scores[generator.id][variant.id] = score;

    let generated;
    try {
      generated = await generator.generate(specPath, dir);
    } catch (error) {
      const message = (error.stderr || error.message || String(error)).toString().trim().split("\n").slice(-5).join("\n");
      score.setupErrors.push(`Generowanie nie powiodło się: ${message}`);
      for (const testCase of results.cases) {
        testCase.results[key] = unsupported(testCase.id) ? { skip: true } : { pass: false, actual: "(brak typów)" };
      }
      console.log(`  generation failed: ${message}`);
      continue;
    }

    const typesName = `${generator.id}--${variant.id}${path.extname(generated.mainFile)}`;
    await cp(generated.mainFile, path.join(siteDir, "types", typesName));
    // GitHub Pages serves .ts as video/mp2t, so the browser-viewable copy is plain text.
    await cp(generated.mainFile, path.join(siteDir, "types", `${typesName}.txt`));

    // Operation types first: some adapters collect their imports while mapping operations.
    const opTypes = {};
    for (const op of operations) {
      opTypes[op.alias] = generated.opType(describeOperation(spec, op));
    }

    const { source, caseLines, preludeLines } = buildAssertions(generated.header, buildPrelude(opTypes));
    const assertionsFile = path.join(dir, "assertions.ts");
    await writeFile(assertionsFile, source);

    const { diagnostics, actualTypes } = check(assertionsFile, cases.length);

    const failedLines = new Set();
    for (const diagnostic of diagnostics) {
      const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n");
      if (!diagnostic.file) {
        score.setupErrors.push(message);
        continue;
      }

      const fileName = path.resolve(diagnostic.file.fileName);
      const { line } = diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start ?? 0);
      if (fileName === path.resolve(assertionsFile) && !(line >= preludeLines.start && line <= preludeLines.end)) {
        failedLines.add(line);
      } else {
        score.setupErrors.push(`${path.relative(dir, fileName)}:${line + 1} ${message.split("\n")[0]}`);
      }
    }

    cases.forEach((testCase, index) => {
      if (unsupported(testCase.id)) {
        results.cases[index].results[key] = { skip: true };
        return;
      }
      const pass = !failedLines.has(caseLines[index]);
      if (pass) score.passed++;
      results.cases[index].results[key] = { pass, actual: actualTypes[index] };
    });

    console.log(`  ${score.passed}/${score.total} passed, ${score.setupErrors.length} setup errors`);
    for (const error of score.setupErrors.slice(0, 20)) console.log(`  ! ${error}`);
    for (const testCase of results.cases) {
      const result = testCase.results[key];
      if (result && !result.pass && !result.skip) console.log(`  ✗ ${testCase.id}: ${result.actual}`);
    }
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

/** Operation details the adapters need, read from the spec. */
function describeOperation(spec, op) {
  const operation = spec.paths?.[op.path]?.[op.method] ?? {};
  const parameters = [...(spec.paths?.[op.path]?.parameters ?? []), ...(operation.parameters ?? [])];
  return {
    ...op,
    opId: operation.operationId ?? `${op.method}${op.path.replace(/[^A-Za-z0-9]+/g, "_")}`,
    statuses: Object.keys(operation.responses ?? {}).map(Number).filter(Number.isFinite),
    pathParams: parameters.filter((parameter) => parameter.in === "path").length,
    hasBody: Boolean(operation.requestBody),
  };
}

/** One type alias per case on a single line, so a diagnostic's line tells which case failed. */
function buildAssertions(header, prelude) {
  const lines = [
    ...header.split("\n"),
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
    lib: ["lib.es2022.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
    types: [],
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

  // Only diagnostics from the assertions file and the generated code it imports, not from node_modules.
  const diagnostics = ts
    .getPreEmitDiagnostics(program)
    .filter((diagnostic) => !diagnostic.file || !diagnostic.file.fileName.includes("node_modules"));
  return { diagnostics, actualTypes };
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
