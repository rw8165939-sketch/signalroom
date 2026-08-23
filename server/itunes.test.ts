import { describe, expect, it, vi } from "vitest";
import { enrichTrendingWithArchive, mapTrendingResults } from "./itunes";

describe("iTunes daily top ten", () => {
  it("maps the requested India music search result into playable radio programme entries", () => {
    const tracks = mapTrendingResults([
      {
        trackId: 42,
        trackName: "Signal Test",
        artistName: "Test Artist",
        collectionName: "Test Collection",
        artworkUrl100: "https://images.example/100x100.jpg",
        trackTimeMillis: 213_000,
        primaryGenreName: "Bollywood",
        releaseDate: "2026-08-23T00:00:00Z",
        previewUrl: "https://audio.itunes.apple.com/test.m4a",
        trackViewUrl: "https://music.apple.com/in/test",
      },
    ]);

    expect(tracks).toEqual([
      expect.objectContaining({
        id: "itunes-42",
        title: "Signal Test",
        artist: "Test Artist",
        duration: 213,
        image: "https://images.example/600x600.jpg",
        audioUrl: "https://audio.itunes.apple.com/test.m4a",
        catalogUrl: "https://music.apple.com/in/test",
        downloadUrls: [{ quality: "Preview", url: "https://audio.itunes.apple.com/test.m4a" }],
      }),
    ]);
  });

  it("keeps iTunes catalogue metadata but prefers a matching full archive stream over the 30-second preview", async () => {
    const [track] = mapTrendingResults([{
      trackId: 77,
      trackName: "Signal Test",
      artistName: "Test Artist",
      trackTimeMillis: 213_000,
      previewUrl: "https://audio.itunes.apple.com/preview.m4a",
    }]);
    const lookup = vi.fn().mockResolvedValue([{
      id: "archive-77",
      title: "Signal Test",
      artist: "Test Artist",
      album: "Archive Collection",
      image: "",
      duration: 213,
      language: "Hindi",
      year: "2026",
      audioUrl: "https://aac.saavncdn.com/archive_160.mp4",
      downloadUrls: [{ quality: "160kbps", url: "https://aac.saavncdn.com/archive_160.mp4" }],
    }]);

    const [enriched] = await enrichTrendingWithArchive([track], lookup);

    expect(lookup).toHaveBeenCalledWith("Signal Test Test Artist", 3);
    expect(enriched).toEqual(expect.objectContaining({
      duration: 213,
      audioUrl: "https://aac.saavncdn.com/archive_160.mp4",
      source: "JioSaavn stream",
    }));
  });
});
