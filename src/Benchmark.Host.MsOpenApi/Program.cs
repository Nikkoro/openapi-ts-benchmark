using System.Reflection;
using System.Text.Json.Serialization;
using Benchmark.Contracts;

var configured = BenchmarkSetup.IsConfigured;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddBenchmarkApi(configured);
builder.Services.AddOpenApi(options =>
{
    if (!configured)
    {
        // Default variant: AddOpenApi() as the .NET 10 template has it (OpenAPI 3.1).
        return;
    }

    // JsonPropertyInfo.IsGetNullable comes from the nullable annotations, and is false for non-nullable value types.
    options.AddSchemaTransformer((schema, context, _) =>
    {
        if (context.JsonPropertyInfo is not null || schema.Properties is not { Count: > 0 } properties)
        {
            return Task.CompletedTask;
        }

        if (BenchmarkSetup.NonNullableIsRequired)
        {
            // "tuned": every property the serializer never writes as null is required.
            foreach (var property in context.JsonTypeInfo.Properties)
            {
                if (!property.IsGetNullable && properties.ContainsKey(property.Name))
                {
                    (schema.Required ??= new HashSet<string>()).Add(property.Name);
                }
            }
        }

        // Derived types of a [JsonPolymorphic] hierarchy get the discriminator as an optional property,
        // which makes it `kind?: "circle"` in TypeScript and breaks narrowing. The serializer always writes it.
        var discriminator = FindDiscriminator(context.JsonTypeInfo.Type);
        if (discriminator is not null && properties.ContainsKey(discriminator))
        {
            (schema.Required ??= new HashSet<string>()).Add(discriminator);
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

static string? FindDiscriminator(Type type)
{
    for (var current = type.BaseType; current is not null; current = current.BaseType)
    {
        var polymorphic = current.GetCustomAttribute<JsonPolymorphicAttribute>();
        if (polymorphic is not null)
        {
            return polymorphic.TypeDiscriminatorPropertyName ?? "$type";
        }
    }

    return null;
}
