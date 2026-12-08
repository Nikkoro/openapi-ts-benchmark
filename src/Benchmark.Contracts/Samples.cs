namespace Benchmark.Contracts;

/// <summary>Sample payloads so "Try it" in Scalar returns something realistic.</summary>
internal static class Samples
{
    public static MatrixRequired MatrixRequired() => new()
    {
        Text = "hello",
        NullableText = null,
        Count = 1,
        NullableCount = null,
        BigCount = 9_007_199_254_740_993,
        Amount = 12.34m,
        Flag = true,
        Id = Guid.Parse("7f5d2a3e-2a5c-4c8e-9a51-2a7f0f8d1c11"),
        CreatedAt = new DateTimeOffset(2026, 12, 8, 19, 0, 0, TimeSpan.FromHours(1)),
        Day = new DateOnly(2026, 12, 8),
        Status = Status.Active,
        NullableStatus = null,
        Tags = ["a", "b"],
        NullableTags = ["a", null],
        Scores = new Dictionary<string, int> { ["x"] = 1 },
        Nested = new NestedDto { Value = "nested" },
        NullableNested = null,
        Shape = new Circle { Radius = 2 },
        Shapes = [new Circle { Radius = 1 }, new Square { Side = 3 }],
    };

    public static MatrixPlain MatrixPlain() => new()
    {
        Text = "hello",
        Count = 1,
        Status = Status.Active,
        Tags = ["a"],
        Shapes = [new Square { Side = 3 }],
    };

    public static OrderResponse Order(CreateOrderRequest request) => new()
    {
        Id = Guid.NewGuid(),
        CustomerEmail = request.CustomerEmail,
        Note = request.Note,
        Status = request.Status,
    };

    public static PagedResponse<NestedDto> Page(SearchQuery query) => new()
    {
        Items = [new NestedDto { Value = $"{query.Term} #{query.Page}" }],
        TotalCount = 1,
    };
}
