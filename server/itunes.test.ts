import { describe, expect, it } from "vitest";
import { mapTrendingResults } from "./itunes";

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
});
