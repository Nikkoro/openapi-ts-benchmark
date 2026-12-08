// What "correct" TypeScript looks like for every case in the benchmark.
// Each case compares a subject type (taken from the generated `paths`) with the expected type,
// using strict type equality, so `?`, `| null` and `| string` all count.
//
// Every endpoint exists twice, as minimal API (/minimal/...) and as a controller (/controller/...),
// and every case below is generated for both.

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
    description: "Reguła: każde nie-nullable pole = required. SupportNonNullableReferenceTypes + NonNullableReferenceTypesAsRequired + filtr dla value typów + UseAllOfToExtendReferenceSchemas + polimorfizm z adnotacji.",
  },
  {
    id: "swashbuckle-explicit",
    label: "Swashbuckle · explicit",
    description: "Reguła: required tylko z C# `required`. SupportNonNullableReferenceTypes + UseAllOfToExtendReferenceSchemas + polimorfizm z adnotacji.",
  },
  {
    id: "msopenapi-default",
    label: "MS OpenApi · default",
    description: "Microsoft.AspNetCore.OpenApi 10, AddOpenApi() bez opcji (OpenAPI 3.1).",
  },
  {
    id: "msopenapi-tuned",
    label: "MS OpenApi · tuned",
    description: "Reguła: każde nie-nullable pole = required. NumberHandling.Strict + RespectNullableAnnotations + transformer (nie-nullable i discriminator = required).",
  },
  {
    id: "msopenapi-explicit",
    label: "MS OpenApi · explicit",
    description: "Reguła: required tylko z C# `required`. NumberHandling.Strict + RespectNullableAnnotations + transformer tylko dla discriminatora.",
  },
];

const surfaces = [
  { key: "minimal", prefix: "M", label: "minimal API" },
  { key: "controller", prefix: "C", label: "kontroler" },
];

const helpers = `
type JsonOf<C> = C extends { "application/json": infer B } ? B : C extends object ? C[keyof C] : never;
type Res<O, S extends number> = O extends { responses: infer R }
  ? S extends keyof R ? (R[S] extends { content: infer C } ? JsonOf<C> : never) : never
  : never;
type Body<O> = O extends { requestBody?: infer B } ? (NonNullable<B> extends { content: infer C } ? JsonOf<C> : never) : never;
type Query<O> = O extends { parameters: { query?: infer Q } } ? NonNullable<Q> : never;
type PathParams<O> = O extends { parameters: { path?: infer Q } } ? NonNullable<Q> : never;
type Headers<O> = O extends { parameters: { header?: infer Q } } ? NonNullable<Q> : never;
type HasStatus<O, S extends number> = O extends { responses: infer R } ? (S extends keyof R ? true : false) : false;
type IsOptional<T, K extends keyof T> = {} extends Pick<T, K> ? true : false;
type AcceptsNull<T> = null extends T ? true : false;

// Common operation shape (the one openapi-typescript emits), so every generator is checked the same way.
// Responses without a body (void, undefined, unknown) become "no content".
type ToResponses<R> = {
  [S in keyof R as S extends \`\${infer N extends number}\` ? N : S]: [R[S]] extends [void]
    ? { content?: never }
    : unknown extends R[S] ? { content?: never } : { content: { "application/json": R[S] } };
};
type MakeOp<B, Q, P, H, R> = {
  requestBody: [B] extends [never] ? never : { content: { "application/json": B } };
  parameters: { query?: Q; path?: P; header?: H };
  responses: ToResponses<R>;
};
`;

/** The operations every generator has to expose, per surface. */
export const operations = surfaces.flatMap(({ key: s, prefix: p }) => [
  { alias: `${p}MatrixRequiredOp`, path: `/${s}/matrix/required`, method: "get" },
  { alias: `${p}MatrixPlainOp`, path: `/${s}/matrix/plain`, method: "get" },
  { alias: `${p}MaybeOp`, path: `/${s}/matrix/maybe`, method: "get" },
  { alias: `${p}List`, path: `/${s}/orders`, method: "get" },
  { alias: `${p}Create`, path: `/${s}/orders`, method: "post" },
  { alias: `${p}Get`, path: `/${s}/orders/{id}`, method: "get" },
  { alias: `${p}Put`, path: `/${s}/orders/{id}`, method: "put" },
  { alias: `${p}Patch`, path: `/${s}/orders/{id}`, method: "patch" },
  { alias: `${p}Delete`, path: `/${s}/orders/{id}`, method: "delete" },
  { alias: `${p}Pay`, path: `/${s}/orders/{id}/payments`, method: "post" },
]);

/** Type aliases available to every case, given each operation's type expression from the generator adapter. */
export function buildPrelude(opTypes) {
  const ops = operations.map((op) => `type ${op.alias} = ${opTypes[op.alias]};`);
  const derived = surfaces.map(({ prefix: p }) => `
type ${p}MatrixRequired = Res<${p}MatrixRequiredOp, 200>;
type ${p}MatrixPlain = Res<${p}MatrixPlainOp, 200>;
type ${p}Maybe = Res<${p}MaybeOp, 200>;`);
  return [helpers, ...ops, ...derived].join("\n");
}

const status = `"Active" | "Suspended"`;
const level = `"Low" | "Normal" | "very-high"`;
const nested = `{ value: string }`;

/** Response type matrix: [key, expected type, note]. */
const matrixFields = [
  ["text", "string"],
  ["nullableText", "string | null"],
  ["count", "number"],
  ["nullableCount", "number | null"],
  ["bigCount", "number"],
  ["amount", "number"],
  ["ratio", "number"],
  ["flag", "boolean"],
  ["id", "string"],
  ["createdAt", "string"],
  ["day", "string", "DateOnly"],
  ["time", "string", "TimeOnly"],
  ["duration", "string", "TimeSpan (STJ zapisuje jako \"01:30:00\")"],
  ["blob", "string", "byte[] (base64)"],
  ["link", "string", "Uri"],
  ["status", status],
  ["nullableStatus", `${status} | null`],
  ["level", level, "Enum z [JsonStringEnumMemberName(\"very-high\")]"],
  ["tags", "string[]"],
  ["nullableTags", "(string | null)[]", "List<string?>: STJ nie rozróżnia nullowalności elementów generyka."],
  ["optionalItems", `${nested}[] | null`, "Nullable lista: IReadOnlyList<NestedDto>?"],
  ["scores", "{ [key: string]: number }"],
  ["nested", nested],
  ["nullableNested", `${nested} | null`],
  ["price", "{ amount: number; currency: string }", "Positional record Money(decimal Amount, string Currency)"],
  ["payload", "unknown", "JsonElement: dowolny JSON"],
];

const cases = [];
const add = (testCase) => cases.push(testCase);

function matrixCases(surface, dto, groupLabel) {
  const group = `${groupLabel} · ${surface.label}`;
  const subject = `${surface.prefix}${dto}`;

  for (const [key, expected, note] of matrixFields) {
    add({
      id: `${dto}@${surface.key}.${key}`,
      group,
      title: key,
      subject: `Pick<${subject}, "${key}">`,
      expected: `{ ${key}: ${expected} }`,
      note,
    });
  }

  add({
    id: `${dto}@${surface.key}.shape.kind`,
    group,
    title: "shape: discriminator",
    subject: `NonNullable<${subject}["shape"]>["kind"]`,
    expected: `"circle" | "square"`,
    note: "Literalny discriminator, bez niego nie ma zawężania typu w switch.",
  });
  add({
    id: `${dto}@${surface.key}.shape.narrowing`,
    group,
    title: "shape: zawężanie do Circle",
    subject: `Extract<NonNullable<${subject}["shape"]>, { kind: "circle" }>["radius"]`,
    expected: "number",
  });
  add({
    id: `${dto}@${surface.key}.shapes.narrowing`,
    group,
    title: "shapes[]: zawężanie do Square",
    subject: `Extract<NonNullable<${subject}["shapes"]>[number], { kind: "square" }>["side"]`,
    expected: "number",
  });
}

function orderCases(surface) {
  const p = surface.prefix;
  const s = surface.key;
  const g = (name) => `Orders · ${surface.label}: ${name}`;
  const c = (id, group, title, subject, expected, note) =>
    add({ id: `orders@${s}.${id}`, group: g(group), title, subject, expected, note });

  // POST body: required/optional × nullable
  const post = "POST /orders: body";
  c("post.customerEmail", post, "customerEmail (required string)", `Pick<Body<${p}Create>, "customerEmail">`, "{ customerEmail: string }");
  c("post.note", post, "note (required string?)", `Pick<Body<${p}Create>, "note">`, "{ note: string | null }", "Trzeba wysłać, może być null.");
  c("post.coupon", post, "coupon (string? bez required)", `Pick<Body<${p}Create>, "coupon">`, "{ coupon?: string | null }");
  c("post.quantity", post, "quantity (required int)", `Pick<Body<${p}Create>, "quantity">`, "{ quantity: number }");
  c("post.priority", post, "priority (int? bez required)", `Pick<Body<${p}Create>, "priority">`, "{ priority?: number | null }");
  c("post.status", post, "status (required enum)", `Pick<Body<${p}Create>, "status">`, `{ status: ${status} }`);
  c("post.packaging.kind", post, "packaging: discriminator", `Body<${p}Create>["packaging"]["kind"]`, `"circle" | "square"`);
  c("post.packaging.narrowing", post, "packaging: zawężanie do Circle", `Extract<Body<${p}Create>["packaging"], { kind: "circle" }>["radius"]`, "number");
  c("post.inserts.optional", post, "inserts: lista z defaultem = opcjonalna", `IsOptional<Body<${p}Create>, "inserts">`, "true");
  c("post.inserts.narrowing", post, "inserts[]: zawężanie do Square", `Extract<NonNullable<Body<${p}Create>["inserts"]>[number], { kind: "square" }>["side"]`, "number");

  // POST body: members with default values
  const defaults = "POST /orders: pola z wartością domyślną";
  const defaultNote = "Ma default w C#, więc front może pominąć.";
  c("post.express", defaults, "bool Express (default false)", `Pick<Body<${p}Create>, "express">`, "{ express?: boolean }", defaultNote);
  c("post.copies", defaults, "int Copies = 1", `Pick<Body<${p}Create>, "copies">`, "{ copies?: number }", defaultNote);
  c("post.currency", defaults, "string Currency = \"PLN\"", `Pick<Body<${p}Create>, "currency">`, "{ currency?: string }", defaultNote);
  c("post.shipping", defaults, "[DefaultValue] string Shipping", `Pick<Body<${p}Create>, "shipping">`, "{ shipping?: string }", "Default też w schemacie: openapi-typescript (--default-non-nullable) może zrobić z tego pole wymagane.");
  c("post.channel", defaults, "string? Channel = \"web\"", `Pick<Body<${p}Create>, "channel">`, "{ channel?: string | null }", defaultNote);
  c("post.tags", defaults, "IReadOnlyList<string> Tags = []", `Pick<Body<${p}Create>, "tags">`, "{ tags?: string[] }", defaultNote);
  c("post.level", defaults, "PriorityLevel Level = Normal", `Pick<Body<${p}Create>, "level">`, `{ level?: ${level} }`, defaultNote);

  // POST responses
  const postRes = "POST /orders: odpowiedzi";
  c("post.201.id", postRes, "201: id", `Pick<Res<${p}Create, 201>, "id">`, "{ id: string }");
  c("post.201.createdAt", postRes, "201: createdAt (z klasy bazowej)", `Pick<Res<${p}Create, 201>, "createdAt">`, "{ createdAt: string }", "Dziedziczenie bez polimorfizmu: record OrderResponse : AuditedResponse.");
  c("post.201.updatedAt", postRes, "201: updatedAt (z klasy bazowej, nullable)", `Pick<Res<${p}Create, 201>, "updatedAt">`, "{ updatedAt: string | null }");
  c("post.400.errors", postRes, "400: errors", `NonNullable<Res<${p}Create, 400>["errors"]>`, "{ [key: string]: string[] }");

  // PUT
  const put = "PUT /orders/{id}";
  c("put.path", put, "path: id", `PathParams<${p}Put>`, "{ id: string }");
  c("put.customerEmail", put, "body: customerEmail", `Pick<Body<${p}Put>, "customerEmail">`, "{ customerEmail: string }");
  c("put.note", put, "body: note (required string?)", `Pick<Body<${p}Put>, "note">`, "{ note: string | null }");
  c("put.quantity", put, "body: quantity", `Pick<Body<${p}Put>, "quantity">`, "{ quantity: number }");
  c("put.packaging.narrowing", put, "body: packaging zawężanie", `Extract<Body<${p}Put>["packaging"], { kind: "square" }>["side"]`, "number");
  c("put.200.note", put, "200: note", `Pick<Res<${p}Put, 200>, "note">`, "{ note: string | null }");
  c("put.404", put, "404 udokumentowane", `HasStatus<${p}Put, 404>`, "true");

  // PATCH
  const patch = "PATCH /orders/{id}";
  c("patch.note", patch, "body: note", `Pick<Body<${p}Patch>, "note">`, "{ note?: string | null }");
  c("patch.quantity", patch, "body: quantity", `Pick<Body<${p}Patch>, "quantity">`, "{ quantity?: number | null }");
  c("patch.status", patch, "body: status", `Pick<Body<${p}Patch>, "status">`, `{ status?: ${status} | null }`);
  c("patch.packaging.optional", patch, "body: packaging opcjonalne", `IsOptional<Body<${p}Patch>, "packaging">`, "true");
  c("patch.packaging.null", patch, "body: packaging przyjmuje null", `AcceptsNull<Body<${p}Patch>["packaging"]>`, "true");
  c("patch.packaging.narrowing", patch, "body: packaging zawężanie", `Extract<NonNullable<Body<${p}Patch>["packaging"]>, { kind: "circle" }>["radius"]`, "number");
  c("patch.200.quantity", patch, "200: quantity", `Pick<Res<${p}Patch, 200>, "quantity">`, "{ quantity: number }");

  // GET list: pagination, sorting, filters
  const list = "GET /orders: paginacja, sortowanie, filtry";
  c("list.names", list, "nazwy parametrów", `keyof Query<${p}List>`, `"page" | "pageSize" | "sort" | "search" | "status" | "createdFrom" | "tags"`, "[FromQuery(Name = ...)] na parametrach konstruktora recordu.");
  c("list.page", list, "page = 1", `Pick<Query<${p}List>, "page">`, "{ page?: number }");
  c("list.pageSize", list, "pageSize = 20", `Pick<Query<${p}List>, "pageSize">`, "{ pageSize?: number }");
  c("list.sort", list, "sort = \"createdAt\"", `Pick<Query<${p}List>, "sort">`, "{ sort?: string }");
  c("list.search", list, "search (string?)", `Pick<Query<${p}List>, "search">`, "{ search?: string }", "W query null nie istnieje, więc idealnie bez | null.");
  c("list.status", list, "status (enum?)", `Pick<Query<${p}List>, "status">`, `{ status?: ${status} }`);
  c("list.createdFrom", list, "createdFrom (DateTimeOffset?)", `Pick<Query<${p}List>, "createdFrom">`, "{ createdFrom?: string }");
  c("list.tags", list, "tags (string[]?)", `Pick<Query<${p}List>, "tags">`, "{ tags?: string[] }");
  c("list.items", list, "200: items[].id", `Pick<Res<${p}List, 200>["items"][number], "id">`, "{ id: string }");
  c("list.page.res", list, "200: page", `Pick<Res<${p}List, 200>, "page">`, "{ page: number }");
  c("list.totalCount", list, "200: totalCount", `Pick<Res<${p}List, 200>, "totalCount">`, "{ totalCount: number }");

  // GET by id
  const get = "GET /orders/{id}";
  c("get.path", get, "path: id", `PathParams<${p}Get>`, "{ id: string }");
  c("get.header", get, "header X-Tenant-Id (wymagany)", `Headers<${p}Get>`, `{ "X-Tenant-Id": string }`);
  c("get.200.status", get, "200: status", `Pick<Res<${p}Get, 200>, "status">`, `{ status: ${status} }`);
  c("get.404", get, "404 udokumentowane", `HasStatus<${p}Get, 404>`, "true");
  c("get.404.title", get, "404: ProblemDetails.title", `Pick<Res<${p}Get, 404>, "title">`, "{ title?: string | null }");

  // DELETE
  const del = "DELETE /orders/{id}";
  c("delete.204", del, "204 udokumentowane", `HasStatus<${p}Delete, 204>`, "true");
  c("delete.204.body", del, "204 bez body", `Res<${p}Delete, 204>`, "never");
  c("delete.404", del, "404 udokumentowane", `HasStatus<${p}Delete, 404>`, "true");

  // Polymorphic root request body
  const pay = "POST /orders/{id}/payments: polimorficzny body";
  c("pay.method", pay, "discriminator method", `Body<${p}Pay>["method"]`, `"card" | "blik" | "transfer"`);
  c("pay.blik", pay, "blik: code (required)", `Pick<Extract<Body<${p}Pay>, { method: "blik" }>, "code">`, "{ code: string }");
  c("pay.card.cardholder", pay, "card: cardholder (opcjonalne)", `Pick<Extract<Body<${p}Pay>, { method: "card" }>, "cardholder">`, "{ cardholder?: string | null }");
  c("pay.transfer.iban", pay, "transfer: iban (required)", `Pick<Extract<Body<${p}Pay>, { method: "transfer" }>, "iban">`, "{ iban: string }");
  c("pay.transfer.amount", pay, "transfer: amount (z klasy bazowej)", `Pick<Extract<Body<${p}Pay>, { method: "transfer" }>, "amount">`, "{ amount: number }");
  c("pay.201.method", pay, "201: payment.method", `Res<${p}Pay, 201>["payment"]["method"]`, `"card" | "blik" | "transfer"`);
  c("pay.201.narrowing", pay, "201: zawężanie payment do card", `Extract<Res<${p}Pay, 201>["payment"], { method: "card" }>["cardToken"]`, "string");

  // Nullable response body
  add({
    id: `maybe@${s}`,
    group: g("inne"),
    title: "body odpowiedzi może być null",
    subject: `${p}Maybe`,
    expected: `${nested} | null`,
    note: s === "minimal" ? "TypedResults.Ok<NestedDto?>(null)" : "ActionResult<NestedDto?>",
  });
}

for (const surface of surfaces) {
  matrixCases(surface, "MatrixRequired", "Response: wszystkie pola `required`");
}
for (const surface of surfaces) {
  matrixCases(surface, "MatrixPlain", "Response: zwykła klasa bez `required`");
}
for (const surface of surfaces) {
  orderCases(surface);
}

export { cases };
