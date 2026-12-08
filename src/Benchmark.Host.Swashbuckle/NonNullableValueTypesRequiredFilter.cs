using System.Reflection;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.OpenApi;
using Swashbuckle.AspNetCore.SwaggerGen;

namespace Benchmark.Host.Swashbuckle;

/// <summary>
/// Adds every property whose read state is NotNull to <c>required</c>.
/// For value types this is the only way Swashbuckle marks them required;
/// for reference types it repeats what NonNullableReferenceTypesAsRequired already does.
/// </summary>
internal sealed class NonNullableValueTypesRequiredFilter : ISchemaFilter
{
    private readonly NullabilityInfoContext _nullability = new();

    public void Apply(IOpenApiSchema schema, SchemaFilterContext context)
    {
        if (schema is not OpenApiSchema concrete || concrete.Properties is not { Count: > 0 } properties)
        {
            return;
        }

        foreach (var property in context.Type.GetProperties(BindingFlags.Public | BindingFlags.Instance))
        {
            var name = property.GetCustomAttribute<JsonPropertyNameAttribute>()?.Name
                ?? JsonNamingPolicy.CamelCase.ConvertName(property.Name);

            if (!properties.ContainsKey(name))
            {
                continue;
            }

            if (_nullability.Create(property).ReadState == NullabilityState.NotNull)
            {
                (concrete.Required ??= new HashSet<string>()).Add(name);
            }
        }
    }
}
