#!/usr/bin/env bash
# Builds the solution once, then starts each host in "dump" mode to write one OpenAPI document per variant.
# Usage: ./scripts/dump-specs.sh [output-dir]   (default: specs)
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
out="${1:-$root/specs}"
mkdir -p "$out"
out="$(cd "$out" && pwd)"

if [[ "${SKIP_BUILD:-}" != "1" ]]; then
  dotnet build "$root/OpenApiTsBenchmark.slnx" -c Release
fi

dump() {
  local project="$1" variant="$2" name="$3"
  echo "::group::$name"
  BENCHMARK_VARIANT="$variant" ASPNETCORE_ENVIRONMENT=Production \
    dotnet run --no-build -c Release --project "$root/src/$project" -- --dump-openapi "$out/$name.json"
  echo "::endgroup::"
}

dump Benchmark.Host.SwashbuckleLegacy default swashbuckle-legacy
dump Benchmark.Host.Swashbuckle       default swashbuckle-default
dump Benchmark.Host.Swashbuckle       tuned    swashbuckle-tuned
dump Benchmark.Host.Swashbuckle       explicit swashbuckle-explicit
dump Benchmark.Host.MsOpenApi         default msopenapi-default
dump Benchmark.Host.MsOpenApi         tuned    msopenapi-tuned
dump Benchmark.Host.MsOpenApi         explicit msopenapi-explicit
