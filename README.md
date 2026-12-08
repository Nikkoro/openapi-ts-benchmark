# OpenAPI → TypeScript benchmark

Ten sam zestaw DTO i endpointów wystawiony przez różne generatory OpenAPI w .NET 10. Każdy dokument przechodzi przez `openapi-typescript` (tego używa front), a kompilator TypeScript sprawdza dla każdego przypadku, czy wygenerowany typ jest **dokładnie** taki, jak powinien (łącznie z `?`, `| null` i `| string`).

Wynik to macierz ✅/❌: przypadek × wariant, plus Scalar z wszystkimi dokumentami w jednym UI.

## Warianty

| Plik | Co to jest |
|---|---|
| `swashbuckle-legacy` | Swashbuckle 10, `AddSwaggerGen()` bez opcji, kontrakty z `<Nullable>disable</Nullable>`. Stan obecny większości serwisów. |
| `swashbuckle-default` | To samo, ale z włączonym nullable. |
| `swashbuckle-tuned` | Reguła „każde nie-nullable pole = required”: `SupportNonNullableReferenceTypes` + `NonNullableReferenceTypesAsRequired` + filtr dla value typów + `UseAllOfToExtendReferenceSchemas` + polimorfizm z `[JsonPolymorphic]`. |
| `swashbuckle-explicit` | Reguła „required tylko z C# `required`”: `SupportNonNullableReferenceTypes` + `UseAllOfToExtendReferenceSchemas` + polimorfizm. |
| `msopenapi-default` | `Microsoft.AspNetCore.OpenApi` 10, samo `AddOpenApi()` (OpenAPI 3.1). |
| `msopenapi-tuned` | Reguła „każde nie-nullable pole = required”: `NumberHandling.Strict` + `RespectNullableAnnotations` + transformer (nie-nullable i discriminator = required). |
| `msopenapi-explicit` | Reguła „required tylko z C# `required`”: `NumberHandling.Strict` + `RespectNullableAnnotations` + transformer tylko dla discriminatora. |

Wspólne dla wszystkich: `JsonStringEnumConverter`, żeby przypadki z enumami mierzyły generator, a nie konwencję enumów.

## Przypadki (240)

Każdy endpoint istnieje dwa razy: jako minimal API (`/minimal/...`) i jako kontroler (`/controller/...`), z identycznymi DTO.

- **Macierz typów w response**, w dwóch stylach DTO: `MatrixRequired` (wszystko `required`) i `MatrixPlain` (zwykła klasa). Typy: string, int, long, decimal, float, bool, Guid, DateTimeOffset, DateOnly, TimeOnly, TimeSpan, byte[], Uri, enum (też z `[JsonStringEnumMemberName]`), listy, nullable lista, słownik, zagnieżdżony obiekt, positional record, `JsonElement`, polimorfizm. Każdy w wersji nullable i nie-nullable.
- **Orders CRUD:**
  - `GET /orders`: paginacja, sortowanie, filtry (enum, data, tablica), `PagedResponse<T>`.
  - `GET /orders/{id}`: path param, wymagany nagłówek, 404 z `ProblemDetails`.
  - `POST /orders`: required/opcjonalne × nullable, pola z wartością domyślną (też `[DefaultValue]`), polimorficzne pole i lista, 201, 400 z `errors`.
  - `PUT /orders/{id}`: pełna zamiana.
  - `PATCH /orders/{id}`: wszystko opcjonalne i nullable.
  - `DELETE /orders/{id}`: 204 bez body.
  - `POST /orders/{id}/payments`: **cały body jest polimorficzny** (karta / BLIK / przelew), z polem z klasy bazowej i opcjonalnymi polami w podtypach. Ta sama unia wraca w response.
- **Inne:** dziedziczenie bez polimorfizmu (`OrderResponse : AuditedResponse`), body odpowiedzi, które może być `null`.

Oczekiwane typy są w [`ts/cases.mjs`](ts/cases.mjs). Żeby dodać przypadek: dodaj property albo endpoint w `src/Benchmark.Contracts` i wpis w `cases.mjs`.

## Uruchomienie lokalnie

Wymaga .NET 10 SDK i Node 22.

```bash
./scripts/dump-specs.sh          # build + specs/*.json dla każdego wariantu
cd ts && npm ci && npm run bench # typy + asercje + raport
open out/site/index.html         # raport (Scalar: out/site/scalar.html, przez dowolny serwer HTTP)
```

Pojedynczy host można też odpalić normalnie (`BENCHMARK_VARIANT=tuned dotnet run --project src/Benchmark.Host.MsOpenApi`) i podejrzeć dokument pod `/openapi/v1.json` albo `/swagger/v1/swagger.json`.

## CI

Workflow `benchmark` odpala się przy zmianach w `src/`, `ts/`, `scripts/` albo ręcznie (`workflow_dispatch`).

- Wyniki w **podsumowaniu joba** (zakładka Actions → run → Summary), działa też z telefonu.
- Cała strona (raport, Scalar, specy, typy) jako artefakt `benchmark-report`.
- **GitHub Pages** (opcjonalnie): na prywatnym repo wymaga płatnego planu. Żeby włączyć: Settings → Pages → Source: *GitHub Actions*, potem zmienna repo `ENABLE_PAGES=true` (Settings → Secrets and variables → Actions → Variables).

Cache NuGet i npm jest włączony od początku, joby nie odpalają się przy zmianach samego README.

## Wnioski (8.12.2026, 240 przypadków)

| Wariant | Wynik |
|---|---|
| Swashbuckle · nullable off | 102/240 |
| Swashbuckle · default | 103/240 |
| Swashbuckle · tuned | **201/240** |
| Swashbuckle · explicit | 171/240 |
| MS OpenApi · default | 105/240 |
| MS OpenApi · tuned | **201/240** |
| MS OpenApi · explicit | 173/240 |

**Bez konfiguracji oba generatory są złe.** Swashbuckle: stringi i obiekty wychodzą jako `| null`, enum nullable gubi `null`, polimorfizm nie zawęża (ani w response, ani w request). MS OpenApi: każda liczba to `string | number`, discriminator jest opcjonalny, więc polimorfizm też nie zawęża.

**„Tuned” kontra „explicit”: wynik zależy od tego, jak wyglądają wasze DTO.**
- *Tuned* wygrywa tylko na `MatrixPlain`, czyli na starych klasach bez `required`, bo sam dopisuje required. Za to **psuje requesty z defaultami**: `int Copies = 1`, `bool Express`, `string Currency = "PLN"`, lista `= []`. Wszystkie wychodzą jako wymagane, a front musiałby je wysyłać.
- *Explicit* poza `MatrixPlain` ma prawie wszystko na zielono (MS: 15 błędów, z czego większość to błędy wspólne poniżej). Defaulty w requestach są poprawnie opcjonalne, PUT/PATCH/POST i polimorficzne body też.
- **Rekomendacja: explicit.** `required` w C# jest źródłem prawdy. W response wszystko `required`, w requeście `required` tylko na tym, co front musi wysłać.

**Błędy wspólne dla wszystkich wariantów (do obejścia konwencją, nie konfiguracją):**
- **Kontroler + query object jako record:** `[FromQuery(Name = "page")]` na parametrze konstruktora jest ignorowany przez ApiExplorer, więc front dostaje `Page`, `PageSize`… (PascalCase). Minimal API respektuje te nazwy.
- **Kontroler + `[FromHeader] string tenantId`:** nagłówek wychodzi jako opcjonalny, mimo nie-nullable typu. W minimal API jest wymagany.
- **`[DefaultValue]`** sprawia, że `openapi-typescript` (domyślne `--default-non-nullable`) robi z pola wymagane. W requestach lepiej go nie używać, sam inicjalizator wystarczy.
- **`List<string?>`**: elementy tracą `null` (ograniczenie NRT dla generyków).
- **Body odpowiedzi `null`** (`ActionResult<T?>`, `Ok<T?>`): nullowalność całego body ginie.
- **Swashbuckle explicit + positional record** (`record Money(decimal Amount, string Currency)`): parametry konstruktora nie są required. MS OpenApi robi to dobrze.

## Uwagi

- `Benchmark.Contracts.Legacy` kompiluje te same pliki co `Benchmark.Contracts`, tylko z wyłączonym nullable. Właściwości jawnie oznaczone `?` (np. `string?`) i tak dostają metadane nullowalności (sprawdzone przez `NullabilityInfoContext`). Prawdziwy kod sprzed NRT nie ma `?` wcale, więc w praktyce wynik `legacy` może być jeszcze gorszy.
- Dokumenty są pobierane z działającej aplikacji (`--dump-openapi`: start na losowym porcie → GET → zapis), identycznie dla Swashbuckle i MS OpenApi.
