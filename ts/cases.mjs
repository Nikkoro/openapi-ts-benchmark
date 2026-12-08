// What "correct" TypeScript looks like for every case in the benchmark.
// Each case compares a subject type (taken from the generated `paths`) with the expected type,
// using strict type equality, so `?`, `| null` and `| string` all count.

/** Variants in display order. Spec files not listed here are still benchmarked, at the end. */
export const variants = [
  {
    id: "swashbuckle-legacy",
    label: "Swashbuckle · nullable off",
    description: "Swashbuckle 10, AddSwaggerGen() bez opcji, kontrakty z <Nullable>disable</Nullable>. Tak wygląda większość serwisów dzisiaj.",
  },
  {
    id: "swashbuckle-default",
    label: "Swashbuckle · default",
    description: "Swashbuckle 10, AddSwaggerGen() bez opcji, nullable włączone.",
  },
  {
    id: "swashbuckle-tuned",
    label: "Swashbuckle · tuned",
    description: "SupportNonNullableReferenceTypes + NonNullableReferenceTypesAsRequired + filtr dla value typów + polimorfizm z adnotacji.",
  },
  {
    id: "msopenapi-default",
    label: "MS OpenApi · default",
    description: "Microsoft.AspNetCore.OpenApi 10, AddOpenApi() bez opcji (OpenAPI 3.1).",
  },
  {
    id: "msopenapi-tuned",
    label: "MS OpenApi · tuned",
    description: "NumberHandling.Strict + RespectNullableAnnotations + transformer: wszystko nie-nullable jest required.",
  },
];

/** Type aliases available to every case. `paths` comes from the generated schema. */
export const prelude = `
type Json<R> = R extends { content: infer C }
  ? C extends { "application/json": infer B } ? B : C[keyof C]
  : never;

type MatrixRequired = Json<paths["/minimal/matrix/required"]["get"]["responses"][200]>;
type MatrixPlain = Json<paths["/minimal/matrix/plain"]["get"]["responses"][200]>;
type MatrixPlainController = Json<paths["/controller/matrix/plain"]["get"]["responses"][200]>;
type OrderRequest = NonNullable<paths["/minimal/orders"]["post"]["requestBody"]>["content"]["application/json"];
type OrderCreated = Json<paths["/minimal/orders"]["post"]["responses"][201]>;
type SearchParams = NonNullable<paths["/minimal/search"]["get"]["parameters"]["query"]>;
type SearchResult = Json<paths["/minimal/search"]["get"]["responses"][200]>;
type MaybeResult = Json<paths["/controller/maybe"]["get"]["responses"][200]>;
`;

const status = `"Active" | "Suspended"`;
const nested = `{ value: string }`;

/** Fields shared by MatrixRequired / MatrixPlain: [key, expected type, note]. */
const matrixFields = [
  ["text", "string"],
  ["nullableText", "string | null"],
  ["count", "number"],
  ["nullableCount", "number | null"],
  ["bigCount", "number"],
  ["amount", "number"],
  ["flag", "boolean"],
  ["id", "string"],
  ["createdAt", "string"],
  ["day", "string"],
  ["status", status],
  ["nullableStatus", `${status} | null`],
  ["tags", "string[]"],
  ["nullableTags", "(string | null)[]", "STJ nie rozróżnia List<string> i List<string?> w runtime, więc generator też zwykle nie."],
  ["scores", "{ [key: string]: number }"],
  ["nested", nested],
  ["nullableNested", `${nested} | null`],
];

function matrixCases(group, subject) {
  const cases = matrixFields.map(([key, expected, note]) => ({
    id: `${subject}.${key}`,
    group,
    title: key,
    subject: `Pick<${subject}, "${key}">`,
    expected: `{ ${key}: ${expected} }`,
    note,
  }));

  cases.push(
    {
      id: `${subject}.shape.kind`,
      group,
      title: "shape: discriminator",
      subject: `${subject}["shape"]["kind"]`,
      expected: `"circle" | "square"`,
      note: "Literalny discriminator — bez niego nie ma zawężania typu w switch.",
    },
    {
      id: `${subject}.shape.narrowing`,
      group,
      title: "shape: zawężanie do Circle",
      subject: `Extract<${subject}["shape"], { kind: "circle" }>["radius"]`,
      expected: "number",
    },
    {
      id: `${subject}.shapes.narrowing`,
      group,
      title: "shapes[]: zawężanie do Square",
      subject: `Extract<${subject}["shapes"][number], { kind: "square" }>["side"]`,
      expected: "number",
    },
  );

  return cases;
}

export const cases = [
  ...matrixCases("Response: wszystkie pola `required` (minimal API)", "MatrixRequired"),
  ...matrixCases("Response: zwykła klasa bez `required` (minimal API)", "MatrixPlain"),
  ...matrixCases("Response: zwykła klasa bez `required` (kontroler)", "MatrixPlainController"),

  ...[
    ["customerEmail", "{ customerEmail: string }", "required string — trzeba wysłać, nie null"],
    ["note", "{ note: string | null }", "required string? — trzeba wysłać, może być null"],
    ["coupon", "{ coupon?: string | null }", "string? bez required — można pominąć"],
    ["quantity", "{ quantity: number }"],
    ["priority", "{ priority?: number | null }", "int? bez required — można pominąć"],
    ["status", `{ status: ${status} }`],
  ].map(([key, expected, note]) => ({
    id: `OrderRequest.${key}`,
    group: "Request body",
    title: key,
    subject: `Pick<OrderRequest, "${key}">`,
    expected,
    note,
  })),
  {
    id: "OrderRequest.packaging.narrowing",
    group: "Request body",
    title: "packaging: zawężanie do Circle",
    subject: `Extract<OrderRequest["packaging"], { kind: "circle" }>["radius"]`,
    expected: "number",
  },

  {
    id: "SearchParams.term",
    group: "Query params ([AsParameters])",
    title: "term (wymagany)",
    subject: `Pick<SearchParams, "term">`,
    expected: "{ term: string }",
  },
  {
    id: "SearchParams.page",
    group: "Query params ([AsParameters])",
    title: "page (ma default = opcjonalny)",
    subject: `Pick<SearchParams, "page">`,
    expected: "{ page?: number }",
  },

  {
    id: "SearchResult.items",
    group: "Inne",
    title: "PagedResponse<T>.items (generyk)",
    subject: `Pick<SearchResult, "items">`,
    expected: `{ items: ${nested}[] }`,
  },
  {
    id: "OrderCreated.note",
    group: "Inne",
    title: "201 Created: note",
    subject: `Pick<OrderCreated, "note">`,
    expected: "{ note: string | null }",
  },
  {
    id: "MaybeResult",
    group: "Inne",
    title: "ActionResult<NestedDto?> (body może być null)",
    subject: "MaybeResult",
    expected: `${nested} | null`,
    note: "Znany problem: generatory gubią nullowalność całego body odpowiedzi.",
  },
];
