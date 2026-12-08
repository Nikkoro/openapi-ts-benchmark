using Benchmark.Contracts;

var tuned = BenchmarkSetup.IsTuned;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddBenchmarkApi(tuned);
builder.Services.AddOpenApi(options =>
{
    if (!tuned)
    {
        // Default variant: AddOpenApi() as the .NET 10 template has it (OpenAPI 3.1).
        return;
    }

    // Every property the serializer never writes as null is required (no `?` in TypeScript).
    // JsonPropertyInfo.IsGetNullable comes from the nullable annotations, and is false for non-nullable value types.
    options.AddSchemaTransformer((schema, context, _) =>
    {
        if (context.JsonPropertyInfo is not null || schema.Properties is not { Count: > 0 } properties)
        {
            return Task.CompletedTask;
        }

        foreach (var property in context.JsonTypeInfo.Properties)
        {
            if (!property.IsGetNullable && properties.ContainsKey(property.Name))
            {
                (schema.Required ??= new HashSet<string>()).Add(property.Name);
            }
        }

        return Task.CompletedTask;
    });
});

var app = builder.Build();

app.MapOpenApi();
app.MapControllers();
app.MapBenchmarkEndpoints();

if (await app.TryDumpOpenApiAsync(args, "/openapi/v1.json"))
{
    return;
}

app.Run();
