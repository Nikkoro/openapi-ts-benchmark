using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Routing;

namespace Benchmark.Contracts;

public static class Endpoints
{
    /// <summary>Minimal API endpoints. Controllers live in <see cref="MatrixController"/>.</summary>
    public static IEndpointRouteBuilder MapBenchmarkEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/minimal").WithTags("Minimal API");

        group.MapGet("/matrix/required", () => TypedResults.Ok(Samples.MatrixRequired()))
            .WithName("GetMatrixRequired");

        group.MapGet("/matrix/plain", () => TypedResults.Ok(Samples.MatrixPlain()))
            .WithName("GetMatrixPlain");

        group.MapPost("/orders", Results<Created<OrderResponse>, ValidationProblem> (CreateOrderRequest request) =>
                TypedResults.Created("/minimal/orders/1", Samples.Order(request)))
            .WithName("CreateOrder");

        group.MapGet("/search", ([AsParameters] SearchQuery query) => TypedResults.Ok(Samples.Page(query)))
            .WithName("Search");

        return app;
    }
}

[ApiController]
[Route("controller")]
[Tags("Controller")]
public sealed class MatrixController : ControllerBase
{
    [HttpGet("matrix/plain", Name = "GetMatrixPlainController")]
    public ActionResult<MatrixPlain> GetPlain() => Samples.MatrixPlain();

    /// <summary>Response body that can legitimately be <c>null</c>.</summary>
    [HttpGet("maybe", Name = "GetMaybe")]
    public ActionResult<NestedDto?> GetMaybe() => (NestedDto?)null;
}
