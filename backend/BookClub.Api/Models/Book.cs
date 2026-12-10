namespace BookClub.Api.Models;

public class Book
{
    public ICollection<ReadingProgress> ReadingProgresses { get; set; } = new List<ReadingProgress>();
    public ICollection<ReadingLog> ReadingLogs { get; set; } = new List<ReadingLog>();
    public ICollection<BookRatingEntry> BookRatings { get; set; } = new List<BookRatingEntry>();
    public int Id { get; set; }
    public string? Isbn10 { get; set; }
    public string? Isbn13 { get; set; }
    public required string ExternalId { get; set; }
    public required string Title { get; set; }
    public string? Author { get; set; }
    public ICollection<BookClub> BookClubs { get; set; }
        = new List<BookClub>();
}
