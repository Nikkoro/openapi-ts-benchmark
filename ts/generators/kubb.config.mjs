// Kubb v5, types only (@kubb/plugin-ts). Input and output come from the benchmark runner.
import { adapterOas } from "@kubb/adapter-oas";
import { pluginTs } from "@kubb/plugin-ts";
import { defineConfig } from "kubb/config";

export default defineConfig({
  input: process.env.BENCH_INPUT,
  output: { path: process.env.BENCH_OUTPUT, clean: true },
  // The adapter's default types int64 as bigint, but JSON carries plain numbers; Kubb's docs recommend "number".
  adapter: adapterOas({ integerType: "number" }),
  plugins: [
    pluginTs({
      output: { path: "types.ts", mode: "file" },
      operations: "export",
      enum: { type: "literal" },
    }),
  ],
});
