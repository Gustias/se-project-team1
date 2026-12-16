using BookClub.Api.Data;
using BookClub.Api.Data.Repositories;
using BookClub.Api.Exceptions;
using BookClub.Api.Models;
using BookClub.Api.Services;
using BookClub.Api.Hubs;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Grafana.OpenTelemetry;
using BookClub.Api.Metrics;
using OpenTelemetry.Logs;

var builder = WebApplication.CreateBuilder(args);

if (builder.Environment.IsProduction())
{
    builder.Services.PostConfigure<ForwardedHeadersOptions>(options =>
    {
        options.ForwardedHeaders = ForwardedHeaders.XForwardedProto;
        options.ForwardLimit = 1;
    });
}

var keyPath = builder.Configuration["DataProtection:KeyPath"];

if (!string.IsNullOrWhiteSpace(keyPath))
{
    var keyDirectory = Directory.CreateDirectory(keyPath);

    builder.Services.AddDataProtection()
        .SetApplicationName("BookClub")
        .PersistKeysToFileSystem(keyDirectory);
}

builder.Services.AddOpenTelemetry()
    .WithTracing(configure =>
    {
        configure.UseGrafana();
    })
    .WithMetrics(configure =>
    {
        configure.UseGrafana();
        configure.AddMeter(BookClubMetrics.MeterName);
    });
builder.Logging.AddOpenTelemetry(options =>
{
    options.UseGrafana();
});

builder.Logging.AddFilter<OpenTelemetryLoggerProvider>(
    GlobalExceptionHandler.DevelopmentLogCategory,
    LogLevel.None);

builder.Services.AddControllersWithViews(options =>
{
    options.Filters.Add(new AutoValidateAntiforgeryTokenAttribute());
});

builder.Services.AddDbContext<AppDbContext>(o =>
    o.UseNpgsql(
        builder.Configuration.GetConnectionString("ConnectionString")));

builder.Services
    .AddIdentity<User, IdentityRole<int>>(options =>
    {
        options.Password.RequiredLength = 8;
        options.Password.RequireDigit = true;
        options.Password.RequireUppercase = true;
        options.Password.RequireLowercase = true;
        options.Password.RequireNonAlphanumeric = false;

        options.User.RequireUniqueEmail = true;
    })
    .AddEntityFrameworkStores<AppDbContext>()
    .AddDefaultTokenProviders();

builder.Services.ConfigureApplicationCookie(options =>
{
    options.Cookie.HttpOnly = true;
    options.Cookie.SecurePolicy = CookieSecurePolicy.Always;
    options.Cookie.SameSite = builder.Environment.IsProduction()
        ? SameSiteMode.Lax
        : SameSiteMode.None;

    options.ExpireTimeSpan = TimeSpan.FromDays(7);
    options.SlidingExpiration = true;

    options.Events.OnRedirectToLogin = context =>
    {
        context.Response.StatusCode = StatusCodes.Status401Unauthorized;
        return Task.CompletedTask;
    };

    options.Events.OnRedirectToAccessDenied = context =>
    {
        context.Response.StatusCode = StatusCodes.Status403Forbidden;
        return Task.CompletedTask;
    };
});

builder.Services.AddScoped<BookService>();
builder.Services.AddScoped<ReadingProgressService>();
builder.Services.AddScoped<BookRatingService>();
builder.Services.AddScoped<ReadingLogService>();
builder.Services.AddScoped<BookClubService>();
builder.Services.AddScoped<BookClubInvitationService>();
builder.Services.AddScoped<BookClubDiscussionService>();
builder.Services.AddScoped<DiscussionRealtimeNotifier>();
builder.Services.AddSignalR(options =>
{
    options.MaximumReceiveMessageSize = 4096;
});
builder.Services.AddScoped(typeof(OwnedEntityRepository<>));

builder.Services.AddExceptionHandler<GlobalExceptionHandler>();
builder.Services.AddProblemDetails();

builder.Services.AddSingleton<OpenLibrarySearchCache>(_ =>
    new OpenLibrarySearchCache(
        TimeSpan.FromMinutes(15),
        TimeSpan.FromMinutes(5)));

builder.Services.AddHttpClient<OpenLibraryService>(client =>
{
    client.BaseAddress = new Uri("https://openlibrary.org/");
    client.DefaultRequestHeaders.UserAgent.ParseAdd("BookClubApp");
});

builder.Services.AddCors(options =>
{
    options.AddPolicy("ReactApp", policy =>
    {
        policy
            .WithOrigins(
                "http://localhost:5173",
                "https://localhost:5173"
            )
            .AllowAnyHeader()
            .AllowAnyMethod()
            .AllowCredentials();
    });
});

builder.Services.AddAntiforgery(options =>
{
    options.HeaderName = "X-CSRF-TOKEN";

    options.Cookie.SameSite = builder.Environment.IsProduction()
        ? SameSiteMode.Lax
        : SameSiteMode.None;
    options.Cookie.SecurePolicy = CookieSecurePolicy.Always;
});

builder.Services.AddHealthChecks()
    .AddCheck<DatabaseHealthCheck>(
        "database",
        timeout: TimeSpan.FromSeconds(10));

var app = builder.Build();

await app.ApplyMigrationsAsync();

app.UseExceptionHandler();

app.UseHttpsRedirection();

// The hub uses the existing cookie session. Restrict browser origins even
// when the production frontend proxies requests to the Railway backend.
var discussionOrigins = new HashSet<string>(
    StringComparer.OrdinalIgnoreCase)
{
    "https://bookclub-three-umber.vercel.app"
};

if (!app.Environment.IsProduction())
{
    discussionOrigins.Add("http://localhost:5173");
    discussionOrigins.Add("https://localhost:5173");
}

foreach (var origin in builder.Configuration
    .GetSection("DiscussionRealtime:AllowedOrigins").GetChildren())
{
    if (!string.IsNullOrWhiteSpace(origin.Value))
    {
        discussionOrigins.Add(origin.Value.TrimEnd('/'));
    }
}

app.Use(async (context, next) =>
{
    if (context.Request.Path.StartsWithSegments(BookClubDiscussionHub.Path))
    {
        var origin = context.Request.Headers.Origin;
        if (origin.Count > 0 &&
            (origin.Count != 1 || !discussionOrigins.Contains(origin.ToString())))
        {
            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            return;
        }

        context.Response.Headers.CacheControl = "private, no-store";
    }

    await next(context);
});

if (!app.Environment.IsProduction())
{
    app.UseCors("ReactApp");
}

app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

app.MapHub<BookClubDiscussionHub>(BookClubDiscussionHub.Path, options =>
{
    // Long polling works with the existing HTTP reverse proxy and delivers
    // messages immediately while a request is waiting for an event.
    options.Transports = HttpTransportType.LongPolling;
    options.LongPolling.PollTimeout = TimeSpan.FromSeconds(15);
    options.CloseOnAuthenticationExpiration = true;
}).RequireAuthorization();

app.MapHealthChecks("/health").AllowAnonymous();

app.Run();
