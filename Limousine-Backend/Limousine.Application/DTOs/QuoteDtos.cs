using System;

namespace Limousine.Application.DTOs;

public class SendQuoteDto
{
    [System.ComponentModel.DataAnnotations.Range(1, 100000)]
    public decimal? Price { get; set; }

    [System.ComponentModel.DataAnnotations.MaxLength(500)]
    public string? Notes { get; set; }

    public string Language { get; set; } = "en";   // "en" | "fr"

    public bool SendEmail { get; set; } = true;
}

public class SendQuoteResultDto
{
    public BookingRequestDto Booking { get; set; } = new();
    public string QuoteUrl { get; set; } = string.Empty;
    public bool EmailSent { get; set; }
    public string EmailMessage { get; set; } = string.Empty;
    public DateTime ExpiresAt { get; set; }
}

public class PublicQuoteDto
{
    public string BookingReference { get; set; } = string.Empty;
    public string CustomerFirstName { get; set; } = string.Empty;
    public string ServiceName { get; set; } = string.Empty;
    public string? PackageName { get; set; }
    public string PickupLocation { get; set; } = string.Empty;
    public string? DropoffLocation { get; set; }
    public DateTime PickupDateTime { get; set; }
    public int NumberOfPassengers { get; set; }
    public decimal? Price { get; set; }
    public string Currency { get; set; } = "CAD";
    public string State { get; set; } = "ready";   // ready | expired | confirmed | closed
    public DateTime? ExpiresAt { get; set; }
}