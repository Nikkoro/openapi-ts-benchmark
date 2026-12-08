using System.ComponentModel;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Mvc;

namespace Benchmark.Contracts;

public enum Status
{
    Active,
    Suspended,
}

/// <summary>Enum with a custom wire name for one member.</summary>
public enum PriorityLevel
{
    Low,
    Normal,

    [JsonStringEnumMemberName("very-high")]
    VeryHigh,
}

public sealed record NestedDto
{
    public required string Value { get; init; }
}

/// <summary>Positional record: members come from the primary constructor, no <c>required</c> keyword.</summary>
public sealed record Money(decimal Amount, string Currency);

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

// ---------------------------------------------------------------------------------------------
// Type matrix: one property per type/nullability combination, returned by GET endpoints.
// ---------------------------------------------------------------------------------------------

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
    public required float Ratio { get; init; }
    public required bool Flag { get; init; }
    public required Guid Id { get; init; }
    public required DateTimeOffset CreatedAt { get; init; }
    public required DateOnly Day { get; init; }
    public required TimeOnly Time { get; init; }
    public required TimeSpan Duration { get; init; }
    public required byte[] Blob { get; init; }
    public required Uri Link { get; init; }
    public required Status Status { get; init; }
    public required Status? NullableStatus { get; init; }
    public required PriorityLevel Level { get; init; }
    public required IReadOnlyList<string> Tags { get; init; }
    public required IReadOnlyList<string?> NullableTags { get; init; }
    public required IReadOnlyList<NestedDto>? OptionalItems { get; init; }
    public required IReadOnlyDictionary<string, int> Scores { get; init; }
    public required NestedDto Nested { get; init; }
    public required NestedDto? NullableNested { get; init; }
    public required Money Price { get; init; }
    public required JsonElement Payload { get; init; }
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
    public float Ratio { get; set; }
    public bool Flag { get; set; }
    public Guid Id { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public DateOnly Day { get; set; }
    public TimeOnly Time { get; set; }
    public TimeSpan Duration { get; set; }
    public byte[] Blob { get; set; } = [];
    public Uri Link { get; set; } = new("https://example.com");
    public Status Status { get; set; }
    public Status? NullableStatus { get; set; }
    public PriorityLevel Level { get; set; }
    public List<string> Tags { get; set; } = [];
    public List<string?> NullableTags { get; set; } = [];
    public List<NestedDto>? OptionalItems { get; set; }
    public Dictionary<string, int> Scores { get; set; } = [];
    public NestedDto Nested { get; set; } = new() { Value = string.Empty };
    public NestedDto? NullableNested { get; set; }
    public Money Price { get; set; } = new(0, "PLN");
    public JsonElement Payload { get; set; }
    public Shape Shape { get; set; } = new Circle { Radius = 1 };
    public List<Shape> Shapes { get; set; } = [];
}

// ---------------------------------------------------------------------------------------------
// Orders: a CRUD resource exposed identically by minimal API and a controller.
// ---------------------------------------------------------------------------------------------

/// <summary>POST body: the four optional/nullable combinations plus members with default values.</summary>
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

    // Members with a default value: the client may omit them.

    public bool Express { get; init; }

    public int Copies { get; init; } = 1;

    public string Currency { get; init; } = "PLN";

    /// <summary>Same as <see cref="Currency"/>, but the default is also documented with [DefaultValue].</summary>
    [DefaultValue("standard")]
    public string Shipping { get; init; } = "standard";

    /// <summary>Nullable with a non-null default.</summary>
    public string? Channel { get; init; } = "web";

    public IReadOnlyList<string> Tags { get; init; } = [];

    public PriorityLevel Level { get; init; } = PriorityLevel.Normal;

    /// <summary>Polymorphic list in a request, optional.</summary>
    public IReadOnlyList<Shape> Inserts { get; init; } = [];
}

/// <summary>PUT body: full replacement, everything must be sent.</summary>
public sealed record UpdateOrderRequest
{
    public required string CustomerEmail { get; init; }
    public required string? Note { get; init; }
    public required int Quantity { get; init; }
    public required Status Status { get; init; }
    public required Shape Packaging { get; init; }
}

/// <summary>
/// PATCH body: every member optional and nullable. Plain STJ cannot tell "not sent" from "null",
/// so this only checks what the client is allowed to send.
/// </summary>
public sealed record PatchOrderRequest
{
    public string? Note { get; init; }
    public int? Quantity { get; init; }
    public Status? Status { get; init; }
    public Shape? Packaging { get; init; }
}

/// <summary>
/// Polymorphic request body (the whole body is the union). The base has a shared member,
/// derived types add required and optional members of their own.
/// </summary>
[JsonPolymorphic(TypeDiscriminatorPropertyName = "method")]
[JsonDerivedType(typeof(CardPayment), "card")]
[JsonDerivedType(typeof(BlikPayment), "blik")]
[JsonDerivedType(typeof(TransferPayment), "transfer")]
public abstract record PaymentRequest
{
    public required decimal Amount { get; init; }
}

public sealed record CardPayment : PaymentRequest
{
    public required string CardToken { get; init; }
    public string? Cardholder { get; init; }
}

public sealed record BlikPayment : PaymentRequest
{
    public required string Code { get; init; }
}

public sealed record TransferPayment : PaymentRequest
{
    public required string Iban { get; init; }
    public string? Title { get; init; }
}

public sealed record PaymentResponse
{
    public required Guid PaymentId { get; init; }
    public required Status Status { get; init; }

    /// <summary>The polymorphic request echoed back: same union in a response.</summary>
    public required PaymentRequest Payment { get; init; }
}

/// <summary>Non-polymorphic base class shared by responses.</summary>
public abstract record AuditedResponse
{
    public required DateTimeOffset CreatedAt { get; init; }
    public required DateTimeOffset? UpdatedAt { get; init; }
}

public sealed record OrderResponse : AuditedResponse
{
    public required Guid Id { get; init; }
    public required string CustomerEmail { get; init; }
    public required string? Note { get; init; }
    public required int Quantity { get; init; }
    public required Status Status { get; init; }
    public required Shape Packaging { get; init; }
    public required bool Express { get; init; }
    public required int Copies { get; init; }
    public required string Currency { get; init; }
    public required IReadOnlyList<string> Tags { get; init; }
    public required PriorityLevel Level { get; init; }
}

public sealed record PagedResponse<T>
{
    public required IReadOnlyList<T> Items { get; init; }
    public required int Page { get; init; }
    public required int PageSize { get; init; }
    public required int TotalCount { get; init; }
}

/// <summary>
/// Query for the list endpoint: pagination, sorting and filters.
/// Positional record so the defaults are visible to minimal API binding (property initializers are not).
/// </summary>
public sealed record OrderListQuery(
    [FromQuery(Name = "page")] int Page = 1,
    [FromQuery(Name = "pageSize")] int PageSize = 20,
    [FromQuery(Name = "sort")] string Sort = "createdAt",
    [FromQuery(Name = "search")] string? Search = null,
    [FromQuery(Name = "status")] Status? Status = null,
    [FromQuery(Name = "createdFrom")] DateTimeOffset? CreatedFrom = null,
    [FromQuery(Name = "tags")] string[]? Tags = null);
