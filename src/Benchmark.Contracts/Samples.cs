using System.Text.Json;

namespace Benchmark.Contracts;

/// <summary>Sample payloads so "Try it" in Scalar returns something realistic.</summary>
internal static class Samples
{
    private static readonly Guid SampleId = Guid.Parse("7f5d2a3e-2a5c-4c8e-9a51-2a7f0f8d1c11");
    private static readonly DateTimeOffset SampleDate = new(2026, 12, 8, 19, 0, 0, TimeSpan.FromHours(1));

    public static MatrixRequired MatrixRequired() => new()
    {
        Text = "hello",
        NullableText = null,
        Count = 1,
        NullableCount = null,
        BigCount = 9_007_199_254_740_993,
        Amount = 12.34m,
        Ratio = 0.5f,
        Flag = true,
        Id = SampleId,
        CreatedAt = SampleDate,
        Day = new DateOnly(2026, 12, 8),
        Time = new TimeOnly(19, 0),
        Duration = TimeSpan.FromMinutes(90),
        Blob = [1, 2, 3],
        Link = new Uri("https://example.com"),
        Status = Status.Active,
        NullableStatus = null,
        Level = PriorityLevel.VeryHigh,
        Tags = ["a", "b"],
        NullableTags = ["a", null],
        OptionalItems = null,
        Scores = new Dictionary<string, int> { ["x"] = 1 },
        Nested = new NestedDto { Value = "nested" },
        NullableNested = null,
        Price = new Money(99.99m, "PLN"),
        Payload = JsonDocument.Parse("""{"any":"json"}""").RootElement,
        Shape = new Circle { Radius = 2 },
        Shapes = [new Circle { Radius = 1 }, new Square { Side = 3 }],
    };

    public static MatrixPlain MatrixPlain() => new()
    {
        Text = "hello",
        Count = 1,
        Status = Status.Active,
        Tags = ["a"],
        Payload = JsonDocument.Parse("{}").RootElement,
        Shapes = [new Square { Side = 3 }],
    };

    public static OrderResponse Order(Guid id) => new()
    {
        Id = id,
        CreatedAt = SampleDate,
        UpdatedAt = null,
        CustomerEmail = "jan@example.com",
        Note = null,
        Quantity = 1,
        Status = Status.Active,
        Packaging = new Square { Side = 10 },
        Express = false,
        Copies = 1,
        Currency = "PLN",
        Tags = [],
        Level = PriorityLevel.Normal,
    };

    public static OrderResponse Created(CreateOrderRequest request) => Order(SampleId) with
    {
        CustomerEmail = request.CustomerEmail,
        Note = request.Note,
        Quantity = request.Quantity,
        Status = request.Status,
        Packaging = request.Packaging,
        Express = request.Express,
        Copies = request.Copies,
        Currency = request.Currency,
        Tags = request.Tags,
        Level = request.Level,
    };

    public static OrderResponse Updated(Guid id, UpdateOrderRequest request) => Order(id) with
    {
        UpdatedAt = SampleDate,
        CustomerEmail = request.CustomerEmail,
        Note = request.Note,
        Quantity = request.Quantity,
        Status = request.Status,
        Packaging = request.Packaging,
    };

    public static OrderResponse Patched(Guid id, PatchOrderRequest request)
    {
        var order = Order(id);
        return order with
        {
            UpdatedAt = SampleDate,
            Note = request.Note ?? order.Note,
            Quantity = request.Quantity ?? order.Quantity,
            Status = request.Status ?? order.Status,
            Packaging = request.Packaging ?? order.Packaging,
        };
    }

    public static PaymentResponse Payment(PaymentRequest request) => new()
    {
        PaymentId = SampleId,
        Status = Status.Active,
        Payment = request,
    };

    public static PagedResponse<OrderResponse> OrderPage(OrderListQuery query) => new()
    {
        Items = [Order(SampleId)],
        Page = query.Page,
        PageSize = query.PageSize,
        TotalCount = 1,
    };
}
