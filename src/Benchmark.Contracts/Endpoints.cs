using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Routing;

namespace Benchmark.Contracts;

/// <summary>
/// Minimal API endpoints. <see cref="MatrixController"/> and <see cref="OrdersController"/>
/// expose the same routes under /controller, so both styles are compared one to one.
/// </summary>
public static class Endpoints
{
    public static IEndpointRouteBuilder MapBenchmarkEndpoints(this IEndpointRouteBuilder app)
    {
        var matrix = app.MapGroup("/minimal/matrix").WithTags("Minimal API: matrix");

        matrix.MapGet("/required", () => TypedResults.Ok(Samples.MatrixRequired()))
            .WithName("GetMatrixRequiredMinimal");

        matrix.MapGet("/plain", () => TypedResults.Ok(Samples.MatrixPlain()))
            .WithName("GetMatrixPlainMinimal");

        matrix.MapGet("/maybe", () => TypedResults.Ok<NestedDto?>(null))
            .WithName("GetMaybeMinimal");

        var orders = app.MapGroup("/minimal/orders").WithTags("Minimal API: orders");

        orders.MapGet("", ([AsParameters] OrderListQuery query) => TypedResults.Ok(Samples.OrderPage(query)))
            .WithName("ListOrdersMinimal");

        orders.MapGet("/{id:guid}", Results<Ok<OrderResponse>, NotFound<ProblemDetails>> (
                Guid id,
                [FromHeader(Name = "X-Tenant-Id")] string tenantId) => TypedResults.Ok(Samples.Order(id)))
            .WithName("GetOrderMinimal");

        orders.MapPost("", Results<Created<OrderResponse>, ValidationProblem> (CreateOrderRequest request) =>
                TypedResults.Created("/minimal/orders/1", Samples.Created(request)))
            .WithName("CreateOrderMinimal");

        orders.MapPut("/{id:guid}", Results<Ok<OrderResponse>, NotFound<ProblemDetails>, ValidationProblem> (
                Guid id,
                UpdateOrderRequest request) => TypedResults.Ok(Samples.Updated(id, request)))
            .WithName("UpdateOrderMinimal");

        orders.MapPatch("/{id:guid}", Results<Ok<OrderResponse>, NotFound<ProblemDetails>, ValidationProblem> (
                Guid id,
                PatchOrderRequest request) => TypedResults.Ok(Samples.Patched(id, request)))
            .WithName("PatchOrderMinimal");

        orders.MapPost("/{id:guid}/payments", Results<Created<PaymentResponse>, ValidationProblem> (
                Guid id,
                PaymentRequest request) => TypedResults.Created($"/minimal/orders/{id}/payments/1", Samples.Payment(request)))
            .WithName("PayOrderMinimal");

        orders.MapDelete("/{id:guid}", Results<NoContent, NotFound<ProblemDetails>> (Guid id) => TypedResults.NoContent())
            .WithName("DeleteOrderMinimal");

        return app;
    }
}

[ApiController]
[Route("controller/matrix")]
[Tags("Controller: matrix")]
public sealed class MatrixController : ControllerBase
{
    [HttpGet("required", Name = "GetMatrixRequiredController")]
    public ActionResult<MatrixRequired> GetRequired() => Samples.MatrixRequired();

    [HttpGet("plain", Name = "GetMatrixPlainController")]
    public ActionResult<MatrixPlain> GetPlain() => Samples.MatrixPlain();

    /// <summary>Response body that can legitimately be <c>null</c>.</summary>
    [HttpGet("maybe", Name = "GetMaybeController")]
    public ActionResult<NestedDto?> GetMaybe() => (NestedDto?)null;
}

[ApiController]
[Route("controller/orders")]
[Tags("Controller: orders")]
public sealed class OrdersController : ControllerBase
{
    [HttpGet(Name = "ListOrdersController")]
    [ProducesResponseType<PagedResponse<OrderResponse>>(StatusCodes.Status200OK)]
    public ActionResult<PagedResponse<OrderResponse>> List([FromQuery] OrderListQuery query) => Samples.OrderPage(query);

    [HttpGet("{id:guid}", Name = "GetOrderController")]
    [ProducesResponseType<OrderResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public ActionResult<OrderResponse> Get(Guid id, [FromHeader(Name = "X-Tenant-Id")] string tenantId) => Samples.Order(id);

    [HttpPost(Name = "CreateOrderController")]
    [ProducesResponseType<OrderResponse>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    public ActionResult<OrderResponse> Create(CreateOrderRequest request) =>
        Created("/controller/orders/1", Samples.Created(request));

    [HttpPut("{id:guid}", Name = "UpdateOrderController")]
    [ProducesResponseType<OrderResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    public ActionResult<OrderResponse> Update(Guid id, UpdateOrderRequest request) => Samples.Updated(id, request);

    [HttpPatch("{id:guid}", Name = "PatchOrderController")]
    [ProducesResponseType<OrderResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    public ActionResult<OrderResponse> Patch(Guid id, PatchOrderRequest request) => Samples.Patched(id, request);

    [HttpPost("{id:guid}/payments", Name = "PayOrderController")]
    [ProducesResponseType<PaymentResponse>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    public ActionResult<PaymentResponse> Pay(Guid id, PaymentRequest request) =>
        Created($"/controller/orders/{id}/payments/1", Samples.Payment(request));

    [HttpDelete("{id:guid}", Name = "DeleteOrderController")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public IActionResult Delete(Guid id) => NoContent();
}
