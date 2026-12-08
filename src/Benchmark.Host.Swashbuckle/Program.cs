using Benchmark.Contracts;
using Benchmark.Host.Swashbuckle;

// Shared with Benchmark.Host.SwashbuckleLegacy (linked file), which references the nullable-disabled contracts.
var tuned = BenchmarkSetup.IsTuned;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddBenchmarkApi(tuned);
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(options =>
{
    if (!tuned)
    {
        // Default variant: AddSwaggerGen() with nothing else, like most existing services.
        return;
    }

    // Non-nullable reference types: not nullable and required.
    options.SupportNonNullableReferenceTypes();
    options.NonNullableReferenceTypesAsRequired();

    // Non-nullable value types (int, bool, DateTime...) are not covered by the options above.
    options.SchemaFilter<NonNullableValueTypesRequiredFilter>();

    // OpenAPI 3.0 cannot put `nullable: true` next to a $ref, so `NestedDto?` and `Status?` lose their null.
    // This wraps such references in allOf, where nullable is allowed.
    options.UseAllOfToExtendReferenceSchemas();

    // Polymorphism from [JsonPolymorphic] / [JsonDerivedType].
    options.UseAllOfForInheritance();
    options.UseOneOfForPolymorphism();
    options.EnableAnnotations(enableAnnotationsForInheritance: true, enableAnnotationsForPolymorphism: true);
});

var app = builder.Build();

app.UseSwagger();
app.MapControllers();
app.MapBenchmarkEndpoints();

if (await app.TryDumpOpenApiAsync(args, "/swagger/v1/swagger.json"))
{
    return;
}

app.Run();
