using Limousine.API.Errors;
using Limousine.Application.DTOs;
using Limousine.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Threading;
using System.Threading.Tasks;

namespace Limousine.API.Controllers
{
    /// <summary>Public endpoints behind the private link that the customer receives with the quote.</summary>
    [AllowAnonymous]
    [Route("api/quotes")]
    [Tags("Quotes")]
    public class QuotesController : BaseApiController
    {
        private readonly IBookingService _bookingService;

        public QuotesController(IBookingService bookingService)
        {
            _bookingService = bookingService;
        }

        [HttpGet("{token}")]
        [ProducesResponseType(typeof(ApiResponse<PublicQuoteDto>), 200)]
        [ProducesResponseType(typeof(ApiResponse), 404)]
        public async Task<ActionResult<ApiResponse<PublicQuoteDto>>> GetQuote(string token, CancellationToken cancellationToken)
        {
            var quote = await _bookingService.GetQuoteByTokenAsync(token, cancellationToken);
            return HandleResult(quote, "Quote retrieved successfully");
        }

        [HttpPost("{token}/confirm")]
        [ProducesResponseType(typeof(ApiResponse<PublicQuoteDto>), 200)]
        [ProducesResponseType(typeof(ApiResponse), 400)]
        [ProducesResponseType(typeof(ApiResponse), 404)]
        public async Task<ActionResult<ApiResponse<PublicQuoteDto>>> Confirm(string token, CancellationToken cancellationToken)
        {
            var quote = await _bookingService.ConfirmQuoteAsync(token, cancellationToken);
            return HandleResult(quote, "Booking confirmed successfully");
        }
    }
}
