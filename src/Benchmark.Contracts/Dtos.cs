using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Mvc;

namespace Benchmark.Contracts;

public enum Status
{
    Active,
    Suspended,
}

public sealed record NestedDto
{
    public required string Value { get; init; }
}

[JsonPolymorphic(TypeDiscriminatorPropertyName = "kind")]
[JsonDerivedType(typeof(Circle), "circle")]
[JsonDerivedType(typeof(Square), "square")]
public abstract record Shape;

public sealed record Circle : Shape
{
    public required double Radius { get; init; }
}

public sealed record Square : Shape
{
    public required double Side { get; init; }
}

/// <summary>
/// Response DTO following the recommended convention: every member is <c>required</c>,
/// because the serializer always writes every property. Nullability comes only from <c>?</c>.
/// </summary>
public sealed record MatrixRequired
{
    public required string Text { get; init; }
    public required string? NullableText { get; init; }
    public required int Count { get; init; }
    public required int? NullableCount { get; init; }
    public required long BigCount { get; init; }
    public required decimal Amount { get; init; }
    public required bool Flag { get; init; }
    public required Guid Id { get; init; }
    public required DateTimeOffset CreatedAt { get; init; }
    public required DateOnly Day { get; init; }
    public required Status Status { get; init; }
    public required Status? NullableStatus { get; init; }
    public required IReadOnlyList<string> Tags { get; init; }
    public required IReadOnlyList<string?> NullableTags { get; init; }
    public required IReadOnlyDictionary<string, int> Scores { get; init; }
    public required NestedDto Nested { get; init; }
    public required NestedDto? NullableNested { get; init; }
    public required Shape Shape { get; init; }
    public required IReadOnlyList<Shape> Shapes { get; init; }
}

/// <summary>
/// The same shape written the way most existing DTOs are: mutable class, no <c>required</c>,
/// defaults to keep the compiler quiet. Shows what the generator infers on its own.
/// </summary>
public sealed class MatrixPlain
{
    public string Text { get; set; } = string.Empty;
    public string? NullableText { get; set; }
    public int Count { get; set; }
    public int? NullableCount { get; set; }
    public long BigCount { get; set; }
    public decimal Amount { get; set; }
    public bool Flag { get; set; }
    public Guid Id { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public DateOnly Day { get; set; }
    public Status Status { get; set; }
    public Status? NullableStatus { get; set; }
    public List<string> Tags { get; set; } = [];
    public List<string?> NullableTags { get; set; } = [];
    public Dictionary<string, int> Scores { get; set; } = [];
    public NestedDto Nested { get; set; } = new() { Value = string.Empty };
    public NestedDto? NullableNested { get; set; }
    public Shape Shape { get; set; } = new Circle { Radius = 1 };
    public List<Shape> Shapes { get; set; } = [];
}

/// <summary>Request DTO: each member encodes one of the four optional/nullable combinations.</summary>
public sealed record CreateOrderRequest
{
    /// <summary>Must be sent, never null.</summary>
    public required string CustomerEmail { get; init; }

    /// <summary>Must be sent, may be null.</summary>
    public required string? Note { get; init; }

    /// <summary>May be omitted, may be null.</summary>
    public string? Coupon { get; init; }

    public required int Quantity { get; init; }

    /// <summary>May be omitted.</summary>
    public int? Priority { get; init; }

    public required Status Status { get; init; }

    public required Shape Packaging { get; init; }
}

public sealed record OrderResponse
{
    public required Guid Id { get; init; }
    public required string CustomerEmail { get; init; }
    public required string? Note { get; init; }
    public required Status Status { get; init; }
}

public sealed record PagedResponse<T>
{
    public required IReadOnlyList<T> Items { get; init; }
    public required int TotalCount { get; init; }
}

public sealed record SearchQuery(
    [FromQuery(Name = "term")] string Term,
    [FromQuery(Name = "page")] int Page = 1);
