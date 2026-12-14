using System.Text.Json;
using BookClub.Api.Exceptions;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Moq;
using Microsoft.Extensions.FileProviders;

namespace BookClub.Api.Tests;

public class GlobalExceptionHandlerTests
{
    private static GlobalExceptionHandler CreateHandler(
        string environmentName = "Production")
    {
        return new GlobalExceptionHandler(
            NullLogger<GlobalExceptionHandler>.Instance,
            NullLoggerFactory.Instance,
            new TestWebHostEnvironment
            {
                EnvironmentName = environmentName
            });
    }

    private static DefaultHttpContext CreateHttpContext()
    {
        var context = new DefaultHttpContext();
        context.Response.Body = new MemoryStream();

        return context;
    }

    private static async Task<JsonElement> ReadResponseBodyAsync(
        HttpResponse response)
    {
        response.Body.Position = 0;

        using var document =
            await JsonDocument.ParseAsync(response.Body);

        return document.RootElement.Clone();
    }

    [Fact]
    public async Task TryHandleAsync_WhenBookNotFound_Returns404()
    {
        var handler = CreateHandler();
        var context = CreateHttpContext();
        var exception = new BookNotFoundException(42);

        var handled = await handler.TryHandleAsync(
            context,
            exception,
            CancellationToken.None);

        var body = await ReadResponseBodyAsync(context.Response);

        Assert.True(handled);
        Assert.Equal(
            StatusCodes.Status404NotFound,
            context.Response.StatusCode);

        Assert.Equal(
            "Not Found",
            body.GetProperty("title").GetString());

        Assert.Equal(
            "Book with ID 42 was not found.",
            body.GetProperty("detail").GetString());
    }

    [Fact]
    public async Task TryHandleAsync_WhenReadingProgressAlreadyExists_Returns409()
    {
        var handler = CreateHandler();
        var context = CreateHttpContext();
        var exception =
            new ReadingProgressAlreadyExistsException();

        var handled = await handler.TryHandleAsync(
            context,
            exception,
            CancellationToken.None);

        var body = await ReadResponseBodyAsync(context.Response);

        Assert.True(handled);
        Assert.Equal(
            StatusCodes.Status409Conflict,
            context.Response.StatusCode);

        Assert.Equal(
            "Conflict",
            body.GetProperty("title").GetString());

        Assert.Equal(
            "Reading progress for this user and book already exists.",
            body.GetProperty("detail").GetString());
    }

    [Fact]
    public async Task TryHandleAsync_WhenDomainExceptionOccurs_Returns400()
    {
        var handler = CreateHandler();
        var context = CreateHttpContext();
        var exception =
            new TestDomainException("Invalid domain state.");

        var handled = await handler.TryHandleAsync(
            context,
            exception,
            CancellationToken.None);

        var body = await ReadResponseBodyAsync(context.Response);

        Assert.True(handled);
        Assert.Equal(
            StatusCodes.Status400BadRequest,
            context.Response.StatusCode);

        Assert.Equal(
            "Bad Request",
            body.GetProperty("title").GetString());

        Assert.Equal(
            "Invalid domain state.",
            body.GetProperty("detail").GetString());
    }

    [Theory]
    [InlineData("Development")]
    [InlineData("Production")]
    public async Task TryHandleAsync_WhenUnexpectedExceptionOccurs_HidesInternalDetails(
        string environmentName)
    {
        var handler = CreateHandler(environmentName);
        var context = CreateHttpContext();

        const string internalMessage =
            "Database password or other internal details.";

        var exception =
            new InvalidOperationException(internalMessage);

        var handled = await handler.TryHandleAsync(
            context,
            exception,
            CancellationToken.None);

        var body = await ReadResponseBodyAsync(context.Response);

        Assert.True(handled);
        Assert.Equal(
            StatusCodes.Status500InternalServerError,
            context.Response.StatusCode);

        Assert.Equal(
            "Internal Server Error",
            body.GetProperty("title").GetString());

        Assert.Equal(
            "An unexpected error occurred.",
            body.GetProperty("detail").GetString());

        Assert.DoesNotContain(
            internalMessage,
            body.ToString());
    }

    [Fact]
    public async Task TryHandleAsync_WhenDevelopment_LogsFullException()
    {
        var logger = new Mock<ILogger<GlobalExceptionHandler>>();
        var developmentLogger = new Mock<ILogger>();
        var loggerFactory = new Mock<ILoggerFactory>();

        loggerFactory
            .Setup(x => x.CreateLogger(
                GlobalExceptionHandler.DevelopmentLogCategory))
            .Returns(developmentLogger.Object);

        var environment = new TestWebHostEnvironment
        {
            EnvironmentName = Environments.Development
        };

        var handler = new GlobalExceptionHandler(
            logger.Object,
            loggerFactory.Object,
            environment);

        var context = CreateHttpContext();
        var exception = new InvalidOperationException(
            "Internal exception details.");

        await handler.TryHandleAsync(
            context,
            exception,
            CancellationToken.None);

        developmentLogger.Verify(x => x.Log(
            LogLevel.Error,
            It.IsAny<EventId>(),
            It.Is<It.IsAnyType>((state, type) =>
                state != null &&
                state.ToString() ==
                "Detailed exception information for local debugging."),
            exception,
            It.IsAny<Func<It.IsAnyType, Exception?, string>>()),
            Times.Once);

        logger.Verify(x => x.Log(
            LogLevel.Error,
            It.IsAny<EventId>(),
            It.Is<It.IsAnyType>((state, type) =>
                state != null &&
                state.ToString() ==
                "Unhandled exception occurred while processing the request. Exception type: InvalidOperationException"),
            null,
            It.IsAny<Func<It.IsAnyType, Exception?, string>>()),
            Times.Once);
    }

    [Fact]
    public async Task TryHandleAsync_WhenProduction_LogsOnlyExceptionType()
    {
        var logger = new Mock<ILogger<GlobalExceptionHandler>>();
        var developmentLogger = new Mock<ILogger>();
        var loggerFactory = new Mock<ILoggerFactory>();

        loggerFactory
            .Setup(x => x.CreateLogger(
                GlobalExceptionHandler.DevelopmentLogCategory))
            .Returns(developmentLogger.Object);

        var environment = new TestWebHostEnvironment
        {
            EnvironmentName = Environments.Production
        };

        var handler = new GlobalExceptionHandler(
            logger.Object,
            loggerFactory.Object,
            environment);

        var context = CreateHttpContext();
        var exception = new InvalidOperationException(
            "Internal exception details.");

        await handler.TryHandleAsync(
            context,
            exception,
            CancellationToken.None);

        logger.Verify(x => x.Log(
            LogLevel.Error,
            It.IsAny<EventId>(),
            It.Is<It.IsAnyType>((state, type) =>
                state != null &&
                state.ToString() ==
                "Unhandled exception occurred while processing the request. Exception type: InvalidOperationException"),
            null,
            It.IsAny<Func<It.IsAnyType, Exception?, string>>()),
            Times.Once);

        developmentLogger.Verify(x => x.Log(
            It.IsAny<LogLevel>(),
            It.IsAny<EventId>(),
            It.IsAny<It.IsAnyType>(),
            It.IsAny<Exception?>(),
            It.IsAny<Func<It.IsAnyType, Exception?, string>>()),
            Times.Never);
    }

    private sealed class TestDomainException : DomainException
    {
        public TestDomainException(string message)
            : base(message)
        {
        }
    }

    private sealed class TestWebHostEnvironment : IWebHostEnvironment
    {
        public string EnvironmentName { get; set; } =
            Environments.Production;

        public string ApplicationName { get; set; } = string.Empty;

        public string WebRootPath { get; set; } = string.Empty;

        public string ContentRootPath { get; set; } = string.Empty;

        public IFileProvider WebRootFileProvider { get; set; } =
            new NullFileProvider();

        public IFileProvider ContentRootFileProvider { get; set; } =
            new NullFileProvider();
    }
}
