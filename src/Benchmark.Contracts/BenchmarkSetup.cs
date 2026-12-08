using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Hosting.Server.Features;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.Extensions.DependencyInjection;

namespace Benchmark.Contracts;

public static class BenchmarkSetup
{
    /// <summary>
    /// Which configuration a host runs with, from the <c>BENCHMARK_VARIANT</c> environment variable:
    /// <list type="bullet">
    /// <item><c>default</c>: framework defaults.</item>
    /// <item><c>tuned</c>: recommended setup, every non-nullable member is marked required.</item>
    /// <item><c>explicit</c>: recommended setup, only members with the C# <c>required</c> modifier are required.</item>
    /// </list>
    /// </summary>
    public static string Variant =>
        (Environment.GetEnvironmentVariable("BENCHMARK_VARIANT") ?? "default").Trim().ToLowerInvariant();

    /// <summary>Whether the JSON options and generator get the recommended setup (tuned or explicit).</summary>
    public static bool IsConfigured => Variant is "tuned" or "explicit";

    /// <summary>Whether non-nullable members are required even without the <c>required</c> modifier.</summary>
    public static bool NonNullableIsRequired => Variant == "tuned";

    /// <summary>
    /// Registers controllers from this assembly and applies the same JSON options to minimal APIs and MVC.
    /// String enums are on in every variant, so enum cases measure the generator, not the enum convention.
    /// </summary>
    public static IServiceCollection AddBenchmarkApi(this IServiceCollection services, bool tuned)
    {
        services.ConfigureHttpJsonOptions(options => Configure(options.SerializerOptions, tuned));
        services.AddControllers()
            .AddApplicationPart(typeof(BenchmarkSetup).Assembly)
            .AddJsonOptions(options => Configure(options.JsonSerializerOptions, tuned));
        return services;
    }

    private static void Configure(JsonSerializerOptions options, bool tuned)
    {
        options.Converters.Add(new JsonStringEnumConverter());

        if (!tuned)
        {
            return;
        }

        // Web defaults allow "123" for numbers, which the built-in generator documents as integer|string.
        options.NumberHandling = JsonNumberHandling.Strict;
        options.RespectNullableAnnotations = true;
        options.RespectRequiredConstructorParameters = true;
        options.AllowOutOfOrderMetadataProperties = true;
    }

    /// <summary>
    /// If the app was started with <c>--dump-openapi &lt;file&gt;</c>, starts it on a random local port,
    /// downloads the document from <paramref name="documentPath"/>, writes it pretty-printed and stops.
    /// Works the same for Swashbuckle and Microsoft.AspNetCore.OpenApi, so every variant is produced identically.
    /// </summary>
    public static async Task<bool> TryDumpOpenApiAsync(this WebApplication app, string[] args, string documentPath)
    {
        var index = Array.IndexOf(args, "--dump-openapi");
        if (index < 0)
        {
            return false;
        }

        if (index + 1 >= args.Length)
        {
            throw new ArgumentException("--dump-openapi needs an output file path.");
        }

        var outputPath = Path.GetFullPath(args[index + 1]);

        app.Urls.Clear();
        app.Urls.Add("http://127.0.0.1:0");
        await app.StartAsync();

        try
        {
            var address = app.Services.GetRequiredService<IServer>()
                .Features.GetRequiredFeature<IServerAddressesFeature>()
                .Addresses.First();

            using var http = new HttpClient { BaseAddress = new Uri(address) };
            var json = await http.GetStringAsync(documentPath);
            var document = JsonNode.Parse(json) ?? throw new InvalidOperationException("Empty OpenAPI document.");

            Directory.CreateDirectory(Path.GetDirectoryName(outputPath)!);
            await File.WriteAllTextAsync(outputPath, document.ToJsonString(new JsonSerializerOptions { WriteIndented = true }));
            Console.WriteLine($"OpenAPI document written to {outputPath}");
        }
        finally
        {
            await app.StopAsync();
        }

        return true;
    }
}
