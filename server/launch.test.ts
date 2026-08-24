import { describe, expect, it } from "vitest";
import { loadLaunchQueue, mapLaunchData } from "./launch";
import { afterEach, vi } from "vitest";

const encryptedMediaUrl = "ID2ieOjCrwfgWvL5sXl4B1ImC5QfbsDydXC3y7gq93pgUu3PQju+TbUMCGC8nhPZlJerplek1ySgClAm1sl3uRw7tS9a8Gtq";

describe("launch Home mapping", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("maps live songs, artist radios, collections, and radio stations into lightweight Home shelves", () => {
    const home = mapLaunchData({
      new_trending: [
        { id: "song-1", title: "Live Song", subtitle: "Live Artist - Live Album", type: "song", image: "https://images.example/150x150.jpg", language: "hindi", year: "2026", more_info: { duration: "180", album: "Live Album", encrypted_media_url: encryptedMediaUrl } },
        { id: "album-1", title: "Live Album", subtitle: "", type: "album", image: "https://images.example/150x150.jpg", language: "hindi", year: "2026", more_info: { artistMap: { primary_artists: [{ name: "Live Artist" }] } } },
      ],
      artist_recos: [{ id: "artist-1", title: "Live Artist", subtitle: "Artist Radio", type: "radio_station", image: "https://images.example/150x150.jpg", more_info: { station_display_text: "Live Artist" } }],
      radio: [{ id: "radio-1", title: "Late Night", subtitle: "Hindi Radio", type: "radio_station", image: "https://images.example/150x150.jpg" }],
    });

    expect(home.trendingSongs).toHaveLength(1);
    expect(home.trendingSongs[0]).toMatchObject({ title: "Live Song", duration: 180 });
    expect(home.artists[0]).toMatchObject({ title: "Live Artist", kind: "artist" });
    expect(home.collections[0]).toMatchObject({ title: "Live Album", kind: "album", subtitle: "Live Artist" });
    expect(home.radio[0]).toMatchObject({ title: "Late Night", kind: "radio" });
  });

  it("derives visible artist cards from live launch songs when artist recommendations are absent", () => {
    const home = mapLaunchData({
      new_trending: [{ id: "song-artist-fallback", title: "Fallback Artist Song", type: "song", image: "https://images.example/150x150.jpg", language: "hindi", more_info: { duration: "180", encrypted_media_url: encryptedMediaUrl, artistMap: { primary_artists: [{ name: "Visible Artist" }] } } }],
      artist_recos: [],
    });

    expect(home.artists).toEqual([expect.objectContaining({ id: "launch-artist:visible artist", title: "Visible Artist", kind: "artist" })]);
  });

  it("loads source-specific artist and featured radio queues rather than recycling the Home shelf", async () => {
    const song = { id: "artist-song", title: "Artist Signal", subtitle: "Artist - Album", type: "song", image: "https://images.example/150x150.jpg", language: "hindi", year: "2026", more_info: { duration: "180", album: "Album", encrypted_media_url: encryptedMediaUrl } };
    const fetchMock = vi.fn((url: string) => {
      if (url.includes("artist.getArtistPageDetails")) return new Response(JSON.stringify({ topSongs: [song] }));
      if (url.includes("webradio.createFeaturedStation")) return new Response(JSON.stringify({ stationid: "station-1" }));
      if (url.includes("webradio.getSong")) return new Response(JSON.stringify({ 0: { song: { ...song, id: "radio-song", title: "Radio Signal" } }, stationid: "station-1" }));
      return new Response(JSON.stringify({ results: [] }));
    });
    vi.stubGlobal("fetch", fetchMock);

    const [artistQueue, radioQueue] = await Promise.all([
      loadLaunchQueue({ kind: "artist", id: "artist-1", title: "Signal Artist", language: "hindi" }),
      loadLaunchQueue({ kind: "radio", id: "radio-1", title: "Signal Radio", language: "hindi" }),
    ]);

    expect(artistQueue.tracks[0]).toMatchObject({ id: "artist-song", title: "Artist Signal" });
    expect(radioQueue.tracks[0]).toMatchObject({ id: "radio-song", title: "Radio Signal" });
    expect(artistQueue.source).toBe("artist");
    expect(radioQueue.source).toBe("station");
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(expect.arrayContaining([expect.stringContaining("artist.getArtistPageDetails"), expect.stringContaining("webradio.createFeaturedStation"), expect.stringContaining("webradio.getSong")]));
  });

  it("labels a regional radio fallback when the station service cannot create a live station", async () => {
    const song = { id: "fallback-song", title: "Fallback Signal", subtitle: "Station - Album", type: "song", image: "https://images.example/150x150.jpg", language: "hindi", year: "2026", more_info: { duration: "180", album: "Album", encrypted_media_url: encryptedMediaUrl } };
    const fetchMock = vi.fn((url: string) => {
      if (url.includes("webradio.createFeaturedStation")) return new Response("", { status: 200 });
      if (url.includes("search.getResults")) return new Response(JSON.stringify({ results: [song] }));
      return new Response(JSON.stringify({ results: [] }));
    });
    vi.stubGlobal("fetch", fetchMock);

    const queue = await loadLaunchQueue({ kind: "radio", id: "radio-1", title: "Signal Radio", language: "hindi" });

    expect(queue).toMatchObject({ source: "station-search", label: "Signal Radio" });
    expect(queue.tracks[0]).toMatchObject({ id: "fallback-song" });
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(expect.arrayContaining([expect.stringContaining("webradio.createFeaturedStation"), expect.stringContaining("search.getResults")]));
  });
});
