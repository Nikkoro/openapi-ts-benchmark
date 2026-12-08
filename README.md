# OpenAPI → TypeScript benchmark

Ten sam zestaw DTO i endpointów wystawiony przez różne generatory OpenAPI w .NET 10. Każdy dokument przechodzi przez `openapi-typescript` (tego używa front), a kompilator TypeScript sprawdza dla każdego przypadku, czy wygenerowany typ jest **dokładnie** taki, jak powinien (łącznie z `?`, `| null` i `| string`).

Wynik to macierz ✅/❌: przypadek × wariant, plus Scalar z wszystkimi dokumentami w jednym UI.

## Warianty

| Plik | Co to jest |
|---|---|
| `swashbuckle-legacy` | Swashbuckle 10, `AddSwaggerGen()` bez opcji, kontrakty z `<Nullable>disable</Nullable>`. Stan obecny większości serwisów. |
| `swashbuckle-default` | To samo, ale z włączonym nullable. |
| `swashbuckle-tuned` | `SupportNonNullableReferenceTypes` + `NonNullableReferenceTypesAsRequired` + filtr dla value typów + polimorfizm z `[JsonPolymorphic]`. |
| `msopenapi-default` | `Microsoft.AspNetCore.OpenApi` 10, samo `AddOpenApi()` (OpenAPI 3.1). |
| `msopenapi-tuned` | `NumberHandling.Strict` + `RespectNullableAnnotations` + schema transformer: wszystko nie-nullable jest required. |

Wspólne dla wszystkich: `JsonStringEnumConverter`, żeby przypadki z enumami mierzyły generator, a nie konwencję enumów.

## Przypadki

- **Response, wszystkie pola `required`** (`MatrixRequired`): rekomendowana konwencja dla odpowiedzi.
- **Response, zwykła klasa bez `required`** (`MatrixPlain`), osobno dla minimal API i kontrolera: tak wygląda większość istniejących DTO.
- **Request body** (`CreateOrderRequest`): cztery kombinacje: wymagane/opcjonalne × nullable/nie-nullable.
- **Query params** przez `[AsParameters]`.
- **Polimorfizm**: `Shape` → `Circle | Square` z discriminatorem `kind`. Sprawdzane jest zawężanie typu, nie sam kształt.
- **Inne**: generyk `PagedResponse<T>`, `201 Created`, `ActionResult<T?>`.

Oczekiwane typy są w [`ts/cases.mjs`](ts/cases.mjs). Żeby dodać przypadek: dodaj property/endpoint w `src/Benchmark.Contracts` i wpis w `cases.mjs`.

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

## Wnioski z pierwszego runu (8.12.2026)

| Wariant | Wynik |
|---|---|
| Swashbuckle · nullable off | 17/72 |
| Swashbuckle · default | 18/72 |
| Swashbuckle · tuned | **60/72** |
| MS OpenApi · default | 18/72 |
| MS OpenApi · tuned | **60/72** |

- Bez konfiguracji oba generatory dają mniej więcej to samo, czyli źle. W Swashbuckle prawie wszystko jest opcjonalne albo `| null`, polimorfizm nie zawęża. W MS OpenApi wszystkie liczby wychodzą jako `string | number`.
- Po dostrojeniu oba dochodzą do 60/72 i **pozostałe błędy są identyczne**, więc wybór generatora nie decyduje o jakości typów. Decyduje konfiguracja i konwencja DTO.
- Pozostałe ❌:
  - **Pola nullable w klasie bez `required`** wychodzą jako `x?: T | null`. Dla requestu to poprawne, dla response nie, a generator nie wie, w którą stronę idzie DTO. Rozwiązanie: w DTO odpowiedzi wszystko `required` (`MatrixRequired` przechodzi w 100%).
  - **`List<string?>`**: elementy kolekcji tracą nullowalność. Ograniczenie NRT/STJ dla generyków.
  - **`ActionResult<T?>`**: nullowalność całego body ginie w obu generatorach.
- Ustawienia, bez których tuned by nie przeszedł: Swashbuckle potrzebuje `UseAllOfToExtendReferenceSchemas()`, bo bez niego `NestedDto?` i `Status?` tracą `null`. MS OpenApi potrzebuje transformera, który oznacza discriminator jako required, bo bez tego polimorfizm nie zawęża.

## Uwagi

- `Benchmark.Contracts.Legacy` kompiluje te same pliki co `Benchmark.Contracts`, tylko z wyłączonym nullable. Właściwości jawnie oznaczone `?` (np. `string?`) i tak dostają metadane nullowalności (sprawdzone przez `NullabilityInfoContext`). Prawdziwy kod sprzed NRT nie ma `?` wcale, więc w praktyce wynik `legacy` może być jeszcze gorszy.
- Dokumenty są pobierane z działającej aplikacji (`--dump-openapi`: start na losowym porcie → GET → zapis), identycznie dla Swashbuckle i MS OpenApi.
