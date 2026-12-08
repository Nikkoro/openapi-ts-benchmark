// TypeScript generators under test. Each one turns a spec into files and maps every benchmark operation
// onto one common shape (MakeOp in cases.mjs), so the same cases run against every generator.

import { execFile } from "node:child_process";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createClient } from "@hey-api/openapi-ts";
import openapiTS, { astToString } from "openapi-typescript";

const run = promisify(execFile);
const tsRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bin = (name) => path.join(tsRoot, "node_modules", ".bin", name);

const pascal = (id) => id.charAt(0).toUpperCase() + id.slice(1);
const camel = (id) => id.charAt(0).toLowerCase() + id.slice(1);
const exportsType = (source, name) => new RegExp(`export (type|interface) ${escapeRegExp(name)}\\b`).test(source);
const escapeRegExp = (value) => value.replace(/[$()*+.?[\\\]^{|}]/g, "\\$&");

async function version(pkg) {
  const json = JSON.parse(await readFile(path.join(tsRoot, "node_modules", pkg, "package.json"), "utf8"));
  return json.version;
}

async function readTree(dir) {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  const files = entries.filter((entry) => entry.isFile() && entry.name.endsWith(".ts"));
  const sources = await Promise.all(files.map((entry) => readFile(path.join(entry.parentPath, entry.name), "utf8")));
  return files.map((entry, index) => ({ file: path.join(entry.parentPath, entry.name), source: sources[index] }));
}

/**
 * @typedef {{ alias: string, path: string, method: string, opId: string, statuses: number[], pathParams: number, hasBody: boolean }} OpInfo
 * @typedef {{ header: string, opType: (op: OpInfo) => string, mainFile: string }} Generated
 */

export const generators = [
  {
    id: "openapi-typescript",
    label: "openapi-typescript",
    package: "openapi-typescript",
    description: "Same typy (`paths`, `components`). Od 19.09.2026 w trybie utrzymania, bez dalszych aktualizacji.",
    unsupported: [],
    async generate(specPath, dir) {
      const source = astToString(await openapiTS(pathToFileURL(specPath)));
      const mainFile = path.join(dir, "schema.ts");
      await writeFile(mainFile, source);
      return {
        mainFile,
        header: `import type { paths } from "./schema";`,
        opType: (op) => `paths["${op.path}"]["${op.method}"]`,
      };
    },
  },

  {
    id: "hey-api",
    label: "Hey API",
    package: "@hey-api/openapi-ts",
    description: "@hey-api/openapi-ts, tylko plugin @hey-api/typescript (bez klienta).",
    unsupported: [],
    async generate(specPath, dir) {
      const out = path.join(dir, "hey");
      await createClient({ input: specPath, output: { path: out }, plugins: ["@hey-api/typescript"], logs: { level: "silent" } });
      const mainFile = path.join(out, "types.gen.ts");
      const source = await readFile(mainFile, "utf8");
      return {
        mainFile,
        header: `import type * as H from "./hey/types.gen";`,
        opType: (op) => {
          const n = pascal(op.opId);
          const data = `H.${n}Data`;
          const errors = exportsType(source, `${n}Errors`) ? ` & H.${n}Errors` : "";
          return `MakeOp<
  ${data} extends { body?: infer B } ? NonNullable<B> : never,
  ${data} extends { query?: infer Q } ? NonNullable<Q> : never,
  ${data} extends { path?: infer P } ? NonNullable<P> : never,
  ${data} extends { headers?: infer X } ? NonNullable<X> : never,
  H.${n}Responses${errors}>`;
        },
      };
    },
  },

  {
    id: "kubb",
    label: "Kubb",
    package: "kubb",
    description: "Kubb v5, tylko @kubb/plugin-ts (operations: export, enumy jako unie, int64 jako number).",
    unsupported: [],
    async generate(specPath, dir) {
      const out = path.join(dir, "kubb");
      await run(bin("kubb"), ["generate", "--config", path.join(tsRoot, "generators", "kubb.config.mjs")], {
        cwd: tsRoot,
        env: { ...process.env, BENCH_INPUT: specPath, BENCH_OUTPUT: out },
      });
      const mainFile = path.join(out, "types.ts");
      return {
        mainFile,
        // With several media types Kubb writes { contentType, data } unions; take the application/json one.
        header: [
          `import type * as K from "./kubb/types";`,
          `type KubbData<T> = [T] extends [{ contentType: string; data: unknown }]`,
          `  ? [Extract<T, { contentType: "application/json" }>] extends [never]`,
          `    ? T extends { data: infer D } ? D : never`,
          `    : Extract<T, { contentType: "application/json" }>["data"]`,
          `  : T;`,
          `type KubbResponses<R> = { [S in keyof R]: KubbData<R[S]> };`,
        ].join("\n"),
        opType: (op) => {
          const options = `K.${pascal(op.opId)}Options`;
          return `MakeOp<
  ${options} extends { body?: infer B } ? NonNullable<B> : never,
  ${options} extends { query?: infer Q } ? NonNullable<Q> : never,
  ${options} extends { path?: infer P } ? NonNullable<P> : never,
  ${options} extends { headers?: infer X } ? NonNullable<X> : never,
  KubbResponses<K.${pascal(op.opId)}Responses>>`;
        },
      };
    },
  },

  {
    id: "orval",
    label: "Orval",
    package: "orval",
    description: "Orval 8: modele, *Params i typy odpowiedzi per status. Path params i nagłówki są argumentami funkcji, nie typami.",
    unsupported: [/\.path$/, /\.header$/],
    async generate(specPath, dir) {
      const out = path.join(dir, "orval");
      await run(bin("orval"), ["--config", path.join(tsRoot, "generators", "orval.config.mjs")], {
        cwd: tsRoot,
        env: { ...process.env, BENCH_INPUT: specPath, BENCH_OUTPUT: out },
      });
      const mainFile = path.join(out, "api.ts");
      const source = await readFile(mainFile, "utf8");
      return {
        mainFile,
        header: `import type * as O from "./orval/api";`,
        opType: (op) => {
          const fn = camel(op.opId);
          const body = op.hasBody ? `NonNullable<Parameters<typeof O.${fn}>[${op.pathParams}]>` : "never";
          const query = exportsType(source, `${pascal(op.opId)}Params`) ? `O.${pascal(op.opId)}Params` : "never";
          // With several media types Orval suffixes the type, e.g. ...Response200ApplicationJson.
          const responses = op.statuses
            .map((status) => [`${fn}Response${status}ApplicationJson`, `${fn}Response${status}`].find((name) => exportsType(source, name)) && status)
            .filter(Boolean)
            .map((status) => {
              const name = [`${fn}Response${status}ApplicationJson`, `${fn}Response${status}`].find((candidate) => exportsType(source, candidate));
              return `${status}: O.${name}["data"]`;
            });
          return `MakeOp<${body}, ${query}, never, never, { ${responses.join("; ")} }>`;
        },
      };
    },
  },

  {
    id: "ng-openapi-gen",
    label: "ng-openapi-gen",
    package: "ng-openapi-gen",
    description: "ng-openapi-gen (Angular): modele i *$Params. Parametry są płaskie, typowana jest tylko odpowiedź sukcesu.",
    unsupported: [/\.404/, /\.400/, /\.204/],
    async generate(specPath, dir) {
      const out = path.join(dir, "ngo");
      await run(bin("ng-openapi-gen"), ["--input", specPath, "--output", out, "--silent", "true"], { cwd: tsRoot });
      const files = await readTree(path.join(out, "fn"));
      const imports = new Set();

      const find = (opId) => {
        for (const name of [camel(opId), `${camel(opId)}$Json`]) {
          const hit = files.find(({ source }) => source.includes(`export function ${name}(`));
          if (hit) {
            const from = "./" + path.relative(dir, hit.file).replaceAll(path.sep, "/").replace(/\.ts$/, "");
            return { fn: name, params: `${pascal(name)}$Params`, from, hasParams: hit.source.includes(`export interface ${pascal(name)}$Params`) };
          }
        }
        return undefined;
      };

      const opType = (op) => {
        const hit = find(op.opId);
        if (!hit) return "MakeOp<never, never, never, never, {}>";
        imports.add(`import type { ${hit.fn}${hit.hasParams ? `, ${hit.params}` : ""} } from "${hit.from}";`);
        const params = hit.hasParams ? hit.params : "{}";
        const success = op.statuses.find((status) => status >= 200 && status < 300) ?? 200;
        return `MakeOp<
  ${params} extends { body?: infer B } ? NonNullable<B> : never,
  Omit<${params}, "body">,
  Pick<${params}, Extract<keyof ${params}, "id">>,
  Pick<${params}, Extract<keyof ${params}, "X-Tenant-Id">>,
  { ${success}: NgoResult<typeof ${hit.fn}> }>`;
      };

      return {
        mainFile: path.join(out, "models.ts"),
        get header() {
          return [
            `import type { Observable } from "rxjs";`,
            `import type { StrictHttpResponse } from "./ngo/strict-http-response";`,
            `type NgoResult<F> = F extends (...args: any[]) => Observable<StrictHttpResponse<infer T>> ? T : never;`,
            ...imports,
          ].join("\n");
        },
        opType,
      };
    },
  },
];

export async function describeGenerators() {
  return Promise.all(
    generators.map(async (generator) => ({
      id: generator.id,
      label: generator.label,
      description: generator.description,
      version: await version(generator.package),
    })),
  );
}
