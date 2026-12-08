// Orval 8. Only the types matter here (models, *Params, *Response{status}); the fetch client gives
// per-status response types to check against. Input and output come from the benchmark runner.
export default {
  bench: {
    input: { target: process.env.BENCH_INPUT },
    output: {
      target: `${process.env.BENCH_OUTPUT}/api.ts`,
      mode: "single",
      client: "fetch",
      clean: true,
      prettier: false,
    },
  },
};
