using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;

namespace BookClub.Api.Exceptions;

public sealed class GlobalExceptionHandler : IExceptionHandler
{
    public const string DevelopmentLogCategory =
        "BookClub.Api.Exceptions.DevelopmentExceptionDetails";
    private readonly ILogger<GlobalExceptionHandler> _logger;
    private readonly ILogger _developmentLogger;
    private readonly IWebHostEnvironment _environment;

    public GlobalExceptionHandler(
        ILogger<GlobalExceptionHandler> logger,
        ILoggerFactory loggerFactory,
        IWebHostEnvironment environment)
    {
        _logger = logger;
        _developmentLogger = loggerFactory.CreateLogger(
            DevelopmentLogCategory);
        _environment = environment;
    }

    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext,
        Exception exception,
        CancellationToken cancellationToken)
    {
        var (statusCode, title, detail) = exception switch
        {
            BookNotFoundException =>
                (
                    StatusCodes.Status404NotFound,
                    "Not Found",
                    exception.Message
                ),

            ReadingProgressAlreadyExistsException =>
                (
                    StatusCodes.Status409Conflict,
                    "Conflict",
                    exception.Message
                ),

            DomainException =>
                (
                    StatusCodes.Status400BadRequest,
                    "Bad Request",
                    exception.Message
                ),

            _ =>
                (
                    StatusCodes.Status500InternalServerError,
                    "Internal Server Error",
                    "An unexpected error occurred."
                )
        };

        if (statusCode == StatusCodes.Status500InternalServerError)
        {
            _logger.LogError(
                "Unhandled exception occurred while processing the request. Exception type: {ExceptionType}",
                exception.GetType().Name);

            if (_environment.IsDevelopment())
            {
                _developmentLogger.LogError(
                    exception,
                    "Detailed exception information for local debugging."
                );
            }
        }

        httpContext.Response.StatusCode = statusCode;

        var problem = new ProblemDetails
        {
            Status = statusCode,
            Title = title,
            Detail = detail
        };

        await httpContext.Response.WriteAsJsonAsync(
            problem,
            cancellationToken);

        return true;
    }
}
