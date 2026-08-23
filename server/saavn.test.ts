import { afterEach, describe, expect, it, vi } from "vitest";
import { buildDownloadUrls, loadCollectionTracks, searchArchive, searchDiscovery } from "./saavn";

const emptySuccess = () => new Response(JSON.stringify({ results: [] }), { status: 200, headers: { "Content-Type": "application/json" } });

describe("archive search transport", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("uses the server-side JioSaavn route directly before considering a relay", async () => {
    const fetchMock = vi.fn().mockResolvedValue(emptySuccess());
    vi.stubGlobal("fetch", fetchMock);

    await expect(searchArchive("Nucleya", 8)).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toContain("https://www.jiosaavn.com/api.php?");
    expect(fetchMock.mock.calls[0]?.[0]).toContain("q=Nucleya");
    expect(fetchMock.mock.calls[0]?.[0]).toContain("n=8");
  });

  it("preserves the supplied ZIP’s AllOrigins fallback after a bounded direct failure", async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(new Error("upstream timeout")).mockResolvedValueOnce(emptySuccess());
    vi.stubGlobal("fetch", fetchMock);

    await expect(searchArchive("Nucleya", 14)).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1]?.[0]).toMatch(/^https:\/\/api\.allorigins\.win\/raw\?url=/);
  });

  it("returns a concise recoverable message when both routes fail", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error("network unavailable"));
    vi.stubGlobal("fetch", fetchMock);

    await expect(searchArchive("Nucleya", 14)).rejects.toThrow("Search is temporarily unavailable");
  });

  it("generates the supplied direct transfer quality choices from a clean Saavn stream URL", () => {
    expect(buildDownloadUrls("https://aac.saavncdn.com/123/track_160.mp4")).toEqual([
      { quality: "320kbps", url: "https://aac.saavncdn.com/123/track_320.mp4" },
      { quality: "160kbps", url: "https://aac.saavncdn.com/123/track_160.mp4" },
      { quality: "96kbps", url: "https://aac.saavncdn.com/123/track_96.mp4" },
    ]);
  });

  it("uses the ZIP-style selected tab to request only the relevant archive result type", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("search.getArtistResults")) return new Response(JSON.stringify({ results: [{ id: "artist-1", name: "Artist Signal", role: "Artist", type: "artist" }] }), { status: 200 });
      if (url.includes("search.getAlbumResults")) return new Response(JSON.stringify({ results: [{ id: "album-1", title: "Album Signal", subtitle: "Artist Signal", type: "album" }] }), { status: 200 });
      if (url.includes("search.getPlaylistResults")) return new Response(JSON.stringify({ results: [{ id: "playlist-1", title: "Playlist Signal", subtitle: "12 Songs", type: "playlist" }] }), { status: 200 });
      return new Response(JSON.stringify({ results: [{ id: "song-1", title: "Song Signal", subtitle: "Artist Signal", type: "song" }] }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const allResult = await searchDiscovery("Signal", 8, "all");
    const artistResult = await searchDiscovery("Signal", 8, "artists");
    const albumResult = await searchDiscovery("Signal", 8, "albums");
    const playlistResult = await searchDiscovery("Signal", 8, "playlists");

    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(allResult.topResults.map(item => item.type)).toEqual(["song"]);
    expect(artistResult.artists[0]?.title).toBe("Artist Signal");
    expect(albumResult.albums[0]?.title).toBe("Album Signal");
    expect(playlistResult.playlists[0]?.title).toBe("Playlist Signal");
  });

  it("loads album and playlist detail queues as playable tracks", async () => {
    const encryptedMediaUrl = "ID2ieOjCrwfgWvL5sXl4B1ImC5QfbsDydXC3y7gq93pgUu3PQju+TbUMCGC8nhPZlJerplek1ySgClAm1sl3uRw7tS9a8Gtq";
    const song = {
      id: "queue-song-1",
      title: "Queue Signal",
      subtitle: "Archive Artist - Queue Album",
      image: "https://c.saavncdn.com/001/queue-150x150.jpg",
      language: "hindi",
      year: "2026",
      more_info: { album: "Queue Album", duration: "273", encrypted_media_url: encryptedMediaUrl },
    };
    const fetchMock = vi.fn((url: string) => new Response(JSON.stringify(url.includes("content.getAlbumDetails") ? { songs: [song] } : { list: [song] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const [albumTracks, playlistTracks] = await Promise.all([
      loadCollectionTracks("album", "album-1"),
      loadCollectionTracks("playlist", "playlist-1"),
    ]);

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(expect.arrayContaining([
      expect.stringContaining("content.getAlbumDetails"),
      expect.stringContaining("albumid=album-1"),
      expect.stringContaining("playlist.getDetails"),
      expect.stringContaining("listid=playlist-1"),
    ]));
    expect(albumTracks[0]).toMatchObject({ id: "queue-song-1", title: "Queue Signal", album: "Queue Album" });
    expect(playlistTracks[0]?.audioUrl).toContain("saavncdn.com");
  });
});
