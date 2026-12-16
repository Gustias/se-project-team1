using System.Text.RegularExpressions;

namespace BookClub.Api.Services;

internal static class BookWorkIdentity
{
    public static (string Canonical, string Prefixed, string Relative)
        GetAliases(string externalId)
    {
        var match = Regex.Match(
            externalId,
            @"^(?:/?works/)?(OL[0-9]+W)$");

        if (!match.Success)
        {
            return (externalId, externalId, externalId);
        }

        var canonical = match.Groups[1].Value;

        return (canonical, $"/works/{canonical}", $"works/{canonical}");
    }
}
