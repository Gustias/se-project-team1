using System.ComponentModel.DataAnnotations;
using BookClub.Api.DTOs;
using BookClub.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BookClub.Api.Controllers;

[ApiController]
[Route("api/books")]
public class BooksController : ControllerBase
{
    private readonly OpenLibraryService _openLibraryService;
    private readonly BookService _bookService;

    public BooksController(
        BookService bookService,
        OpenLibraryService openLibraryService)
    {
        _bookService = bookService;
        _openLibraryService = openLibraryService;
    }

    [HttpGet("search")]
    public async Task<IActionResult> Search(
        [FromQuery] string q,
        CancellationToken cancellationToken,
        [FromQuery, Range(1, 100)] int limit = 100)
    {
        if (string.IsNullOrWhiteSpace(q))
        {
            return BadRequest(
                "Search query cannot be empty.");
        }

        var query = q.Trim();

        if (query.Length > 100)
        {
            return BadRequest(
                "Search query must be 100 characters or fewer.");
        }

        var books =
            await _openLibraryService.SearchBooksAsync(
                query,
                cancellationToken,
                limit);

        return Ok(books);
    }

    [Authorize]
    [HttpPost]
    public async Task<IActionResult> CreateAsync(
        CreateBookDto request,
        CancellationToken cancellationToken)
    {
        var result = await _bookService.CreateAsync(
            request.ExternalId,
            request.Isbn10,
            request.Isbn13,
            request.Title,
            request.Author,
            cancellationToken);

        if (result.Created)
        {
            return CreatedAtAction(
                nameof(Get),
                new { id = result.Book.Id },
                result.Book);
        }

        return Ok(result.Book);
    }

    [HttpGet("{id}")]
    public async Task<IActionResult> Get(
        int id,
        CancellationToken cancellationToken)
    {
        var entry = await _bookService.GetAsync(
            id,
            cancellationToken);

        if (entry is null)
        {
            return NotFound();
        }

        return Ok(entry);
    }
}
