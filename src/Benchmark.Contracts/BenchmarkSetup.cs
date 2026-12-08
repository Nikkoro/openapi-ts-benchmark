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
    /// Which configuration a host runs with. Set through the <c>BENCHMARK_VARIANT</c> environment variable:
    /// <c>default</c> = framework defaults, <c>tuned</c> = the recommended setup.
    /// </summary>
    public static bool IsTuned =>
        string.Equals(Environment.GetEnvironmentVariable("BENCHMARK_VARIANT"), "tuned", StringComparison.OrdinalIgnoreCase);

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
