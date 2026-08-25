import "@testing-library/jest-dom/vitest";
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DiscoveryResult, Track } from "@/services/saavn";
import Home from "./Home";

const { mockUseQuery, mockCollectionUseQuery, mockTrendingUseQuery, mockLaunchUseQuery, mockLaunchQueueUseQuery, mockRefetch } = vi.hoisted(() => ({
  mockUseQuery: vi.fn(),
  mockCollectionUseQuery: vi.fn(),
  mockTrendingUseQuery: vi.fn(),
  mockLaunchUseQuery: vi.fn(),
  mockLaunchQueueUseQuery: vi.fn(),
  mockRefetch: vi.fn(),
}));

vi.mock("@/lib/trpc", () => ({
  trpc: {
    archive: {
      search: {
        useQuery: mockUseQuery,
      },
      collection: {
        useQuery: mockCollectionUseQuery,
      },
    },
    trending: {
      dailyTop10: {
        useQuery: mockTrendingUseQuery,
      },
    },
    launch: {
      home: {
        useQuery: mockLaunchUseQuery,
      },
      queue: {
        useQuery: mockLaunchQueueUseQuery,
      },
    },
  },
}));

const recoveredTrack: Track = {
  id: "recovered-track",
  title: "Recovered Signal",
  artist: "Signal/Room",
  album: "Retry Test",
  image: "",
  duration: 201,
  language: "english",
  year: "2026",
  audioUrl: "https://audio.example/recovered.mp3",
};

const secondTrack: Track = {
  ...recoveredTrack,
  id: "second-track",
  title: "Second Signal",
  artist: "After Hours",
};

const tunedTrack: Track = {
  ...recoveredTrack,
  id: "tuned-track",
  title: "Tuned Frequency",
  artist: "Night Shift",
  downloadUrls: [{ quality: "160kbps", url: "https://aac.saavncdn.com/123/test_160.mp4" }],
};

const longMobileTrack: Track = {
  ...recoveredTrack,
  id: "long-mobile-track",
  title: "A Long Song Title That Stays Readable on Small Mobile Screens",
  artist: "Compact Layout Artist",
  album: "Mobile Playlist Placement",
};

const discovery = (songs: Track[] = [], overrides: Partial<DiscoveryResult> = {}): DiscoveryResult => ({
  topResults: [],
  artists: [],
  songs,
  albums: [],
  playlists: [],
  ...overrides,
});

describe("Home archive recovery", () => {
  beforeEach(() => {
    window.localStorage.clear();
    mockRefetch.mockReset();
    mockUseQuery.mockReset();
    mockCollectionUseQuery.mockReturnValue({ data: [], isLoading: false, isFetching: false, error: null });
    mockTrendingUseQuery.mockReturnValue({ data: [], isLoading: false, isFetching: false, error: null });
    mockLaunchUseQuery.mockReturnValue({ data: undefined, isLoading: false, error: null });
    mockLaunchQueueUseQuery.mockReturnValue({ data: undefined, isLoading: false, error: null });
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("audio", { status: 200, headers: { "Content-Type": "audio/mp4" } })));
    vi.stubGlobal("URL", { createObjectURL: vi.fn(() => "blob:signal-room-download"), revokeObjectURL: vi.fn() });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 1024 });
  });

  it("recovers the archive panel after a retry returns results", () => {
    mockUseQuery.mockReturnValue({
      data: discovery(),
      isLoading: false,
      isFetching: false,
      error: new Error("Search is temporarily unavailable. Please retry in a moment."),
      refetch: mockRefetch,
    });
    const { rerender } = render(<Home />);

    const searchInput = screen.getByLabelText("Search the music archive");
    fireEvent.change(searchInput, { target: { value: "Recovery query" } });
    fireEvent.submit(searchInput.closest("form")!);
    expect(screen.getByText(/Search is temporarily unavailable/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Retry archive/i }));
    expect(mockRefetch).toHaveBeenCalledTimes(1);

    mockUseQuery.mockReturnValue({
      data: discovery([recoveredTrack]),
      isLoading: false,
      isFetching: false,
      error: null,
      refetch: mockRefetch,
    });
    rerender(<Home />);

    expect(screen.getAllByText("Recovered Signal").length).toBeGreaterThan(0);
    expect(screen.queryByText(/Search is temporarily unavailable/i)).not.toBeInTheDocument();
  });

  it("keeps tab-specific archive results warm for fast repeat searches", () => {
    mockUseQuery.mockReturnValue({ data: discovery(), isLoading: false, isFetching: false, error: null, refetch: mockRefetch });
    render(<Home />);

    const options = mockUseQuery.mock.calls[0]?.[1];
    expect(options).toMatchObject({ staleTime: 5 * 60_000, gcTime: 30 * 60_000, refetchOnWindowFocus: false });
  });

  it("renders live JioSaavn Home shelves and plays a selected trending card", () => {
    mockUseQuery.mockReturnValue({ data: discovery(), isLoading: false, isFetching: false, error: null, refetch: mockRefetch });
    mockLaunchUseQuery.mockReturnValue({
      data: {
        trendingSongs: [recoveredTrack, secondTrack],
        artists: [{ id: "artist-1", title: "Signal Artist", subtitle: "Artist Radio", image: "", kind: "artist", language: "hindi", year: "2026" }],
        collections: [{ id: "album-1", title: "Signal Album", subtitle: "Signal Artist", image: "", kind: "album", language: "hindi", year: "2026" }],
        radio: [{ id: "radio-1", title: "Signal Radio", subtitle: "Hindi Radio", image: "", kind: "radio", language: "hindi", year: "" }],
      },
      isLoading: false,
      error: null,
    });
    render(<Home />);

    expect(screen.getByRole("heading", { name: "Trending songs" })).toBeInTheDocument();
    const artistsHeading = screen.getByRole("heading", { name: "Popular artists" });
    const trendingShelf = screen.getByRole("heading", { name: "Trending songs" }).closest(".launch-shelf");
    const artistsShelf = artistsHeading.closest(".launch-shelf");
    expect(artistsHeading).toBeInTheDocument();
    expect(artistsShelf).toHaveClass("launch-shelf--artists");
    expect(trendingShelf?.nextElementSibling).toBe(artistsShelf);
    expect(artistsShelf).toHaveTextContent("Signal Artist");
    expect(screen.getByTestId("launch-home")).toHaveClass("launch-home--receiver-safe");
    expect(screen.getByRole("heading", { name: "Popular albums and singles" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Popular radio" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Recovered Signal/i }));
    expect(screen.getByRole("heading", { name: "Recovered Signal" })).toBeInTheDocument();
    expect(mockLaunchUseQuery.mock.calls[0]?.[1]).toMatchObject({ staleTime: 5 * 60_000, gcTime: 30 * 60_000, refetchOnWindowFocus: false });
  });

  it("sets explicit receiver-safe Home spacing semantics for compact and desktop viewports", async () => {
    mockUseQuery.mockReturnValue({ data: discovery(), isLoading: false, isFetching: false, error: null, refetch: mockRefetch });
    mockLaunchUseQuery.mockReturnValue({ data: { trendingSongs: [recoveredTrack], artists: [{ id: "artist-1", title: "Signal Artist", subtitle: "Artist Radio", image: "", kind: "artist", language: "hindi", year: "2026" }], collections: [], radio: [] }, isLoading: false, error: null });

    Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
    const compact = render(<Home />);
    await waitFor(() => expect(screen.getByTestId("launch-home")).toHaveAttribute("data-layout", "compact"));
    expect(screen.getByTestId("launch-home")).toHaveClass("launch-home--receiver-safe", "launch-home--compact");
    compact.unmount();

    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1280 });
    render(<Home />);
    await waitFor(() => expect(screen.getByTestId("launch-home")).toHaveAttribute("data-layout", "desktop"));
    expect(screen.getByTestId("launch-home")).toHaveClass("launch-home--receiver-safe", "launch-home--desktop");
  });

  it("loads selected artist and radio shelf queues instead of reusing the trending shelf", async () => {
    mockUseQuery.mockReturnValue({ data: discovery(), isLoading: false, isFetching: false, error: null, refetch: mockRefetch });
    mockLaunchUseQuery.mockReturnValue({
      data: {
        trendingSongs: [recoveredTrack],
        artists: [{ id: "artist-1", title: "Signal Artist", subtitle: "Artist Radio", image: "", kind: "artist", language: "hindi", year: "2026" }],
        collections: [],
        radio: [{ id: "radio-1", title: "Signal Radio", subtitle: "Hindi Radio", image: "", kind: "radio", language: "hindi", year: "" }],
      },
      isLoading: false,
      error: null,
    });
    mockLaunchQueueUseQuery.mockImplementation((input: { kind: string }) => ({ data: input.kind === "artist" ? { label: "Signal Artist", tracks: [tunedTrack], source: "artist" } : { label: "Signal Radio", tracks: [secondTrack], source: "station-search" }, isLoading: false, isFetching: false, error: null }));
    render(<Home />);

    fireEvent.click(screen.getByRole("button", { name: /Signal Artist/i }));
    await waitFor(() => expect(screen.getByTestId("artist-playlist-detail")).toBeInTheDocument());
    expect(screen.getByRole("heading", { name: "Signal Artist" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Play Tuned Frequency" }));
    await waitFor(() => expect(screen.getAllByText("Tuned Frequency").length).toBeGreaterThan(0));
    fireEvent.click(screen.getByRole("button", { name: /Back to Home/i }));
    fireEvent.click(screen.getByRole("button", { name: /Signal Radio/i }));
    await waitFor(() => expect(screen.getByTestId("radio-playlist-detail")).toBeInTheDocument());
    expect(screen.getByRole("heading", { name: "Signal Radio" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Play Second Signal" }));
    await waitFor(() => expect(screen.getAllByText("Second Signal").length).toBeGreaterThan(0));
    expect(screen.getByRole("status")).toHaveTextContent("This station is using a live archive mix in your region.");
    expect(mockLaunchQueueUseQuery.mock.calls.some(([input]) => input.kind === "artist" && input.id === "artist-1")).toBe(true);
    expect(mockLaunchQueueUseQuery.mock.calls.some(([input]) => input.kind === "radio" && input.id === "radio-1")).toBe(true);
  });

  it("starts playback from song-row text, then opens the receiver when the active song is selected again", () => {
    mockUseQuery.mockReturnValue({ data: discovery([recoveredTrack]), isLoading: false, isFetching: false, error: null, refetch: mockRefetch });
    render(<Home />);

    const searchInput = screen.getByLabelText("Search the music archive");
    fireEvent.change(searchInput, { target: { value: "Recovered" } });
    fireEvent.submit(searchInput.closest("form")!);
    const songRowText = screen.getByText(recoveredTrack.artist);
    fireEvent.click(songRowText);

    expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();
    fireEvent.click(screen.getByTestId(`track-row-${recoveredTrack.id}`));
    expect(screen.getByText("Signal/Room · Full receiver")).toBeInTheDocument();
  });

  it("clears populated prior results while a different archive query is resolving", async () => {
    mockUseQuery.mockReturnValue({ data: discovery([recoveredTrack]), isLoading: false, isFetching: false, error: null, refetch: mockRefetch });
    const { rerender } = render(<Home />);
    const searchInput = screen.getByLabelText("Search the music archive");

    fireEvent.change(searchInput, { target: { value: "Query A" } });
    fireEvent.submit(searchInput.closest("form")!);
    await waitFor(() => expect(screen.getByText("Recovered Signal")).toBeInTheDocument());

    mockUseQuery.mockReturnValue({ data: discovery([recoveredTrack]), isLoading: false, isFetching: true, error: null, refetch: mockRefetch });
    fireEvent.change(searchInput, { target: { value: "Query B" } });
    fireEvent.submit(searchInput.closest("form")!);
    rerender(<Home />);

    expect(screen.getByText("Search music & download")).toBeInTheDocument();
    expect(screen.getByText(/Searching JioSaavn database for “Query B”/)).toBeInTheDocument();
    expect(screen.queryByText("Recovered Signal")).not.toBeInTheDocument();
    expect(screen.getAllByText("Receiver idle").length).toBeGreaterThan(0);
  });

  it("renders ZIP-style tabs that show song, album, artist, and playlist results on demand", () => {
    mockUseQuery.mockReturnValue({
      data: discovery([recoveredTrack], {
        topResults: [{ id: recoveredTrack.id, title: recoveredTrack.title, subtitle: recoveredTrack.artist, image: "", type: "song", url: "", language: "english", year: "2026" }],
        artists: [{ id: "artist-1", title: "Signal/Room Artist", subtitle: "Artist", image: "", type: "artist", url: "https://example.com/artist", language: "", year: "" }],
        albums: [{ id: "album-1", title: "Signal/Room Album", subtitle: "Album", image: "", type: "album", url: "https://example.com/album", language: "english", year: "2026" }],
        playlists: [{ id: "playlist-1", title: "Signal/Room Playlist", subtitle: "12 Songs", image: "", type: "playlist", url: "https://example.com/playlist", language: "", year: "" }],
      }),
      isLoading: false,
      isFetching: false,
      error: null,
      refetch: mockRefetch,
    });
    render(<Home />);
    const searchInput = screen.getByLabelText("Search the music archive");
    fireEvent.change(searchInput, { target: { value: "Signal" } });
    fireEvent.submit(searchInput.closest("form")!);

    expect(screen.getByText("Top song matches")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Artists" }));
    expect(screen.getByText("Signal/Room Artist")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Albums" }));
    expect(screen.getByText("Signal/Room Album")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Playlists" }));
    expect(screen.getByText("Signal/Room Playlist")).toBeInTheDocument();
  });

  it("uses a multi-line compact metadata layout for long mobile song titles", () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 390 });
    mockUseQuery.mockReturnValue({ data: discovery([longMobileTrack]), isLoading: false, isFetching: false, error: null, refetch: mockRefetch });
    render(<Home />);
    const searchInput = screen.getByLabelText("Search the music archive");
    fireEvent.change(searchInput, { target: { value: "readable title" } });
    fireEvent.submit(searchInput.closest("form")!);

    const title = screen.getByText(longMobileTrack.title);
    const row = screen.getByTestId(`track-row-${longMobileTrack.id}`);
    expect(title).toHaveClass("track-row-title");
    expect(title).not.toHaveClass("truncate");
    expect(row.querySelector(".track-row-mobile-meta")).toHaveTextContent("Mobile Playlist Placement");
    fireEvent.click(screen.getByRole("button", { name: `More options for ${longMobileTrack.title}` }));
    expect(row.querySelector('.track-row-action-menu [aria-label="Save A Long Song Title That Stays Readable on Small Mobile Screens"]')).toBeInTheDocument();
  });

  it("opens album and playlist discovery cards as playable receiver queues", async () => {
    mockUseQuery.mockReturnValue({
      data: discovery([], {
        albums: [{ id: "album-1", title: "Signal/Room Album", subtitle: "Album", image: "", type: "album", url: "", language: "english", year: "2026" }],
        playlists: [{ id: "playlist-1", title: "Signal/Room Playlist", subtitle: "12 Songs", image: "", type: "playlist", url: "", language: "", year: "" }],
      }),
      isLoading: false,
      isFetching: false,
      error: null,
      refetch: mockRefetch,
    });
    mockCollectionUseQuery.mockReturnValue({ data: [recoveredTrack, secondTrack], isLoading: false, isFetching: false, error: null });
    render(<Home />);
    const searchInput = screen.getByLabelText("Search the music archive");
    fireEvent.change(searchInput, { target: { value: "Signal" } });
    fireEvent.submit(searchInput.closest("form")!);

    fireEvent.click(screen.getByRole("button", { name: "Albums" }));
    fireEvent.click(screen.getByRole("button", { name: "Open album Signal/Room Album" }));
    await waitFor(() => expect(screen.getAllByText("Recovered Signal").length).toBeGreaterThan(0));
    expect(screen.getByText("Signal/Room · Full receiver")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close full-screen player" }));
    fireEvent.click(screen.getByRole("button", { name: "Playlists" }));
    fireEvent.click(screen.getByRole("button", { name: "Open playlist Signal/Room Playlist" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Signal/Room Playlist" })).toBeInTheDocument());
    expect(screen.getByText("Playlist contents")).toBeInTheDocument();
    expect(screen.getByText("Full track list")).toBeInTheDocument();
    expect(screen.getAllByText("Second Signal").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Play playlist" }));
    expect(screen.getAllByText("Recovered Signal").length).toBeGreaterThan(0);
  });

  it("opens artist discovery cards in the receiver instead of an external catalog page", async () => {
    mockUseQuery.mockReturnValue({
      data: discovery([recoveredTrack, secondTrack], {
        artists: [{ id: "artist-1", title: "Signal/Room", subtitle: "Artist", image: "", type: "artist", url: "https://example.com/artist", language: "", year: "" }],
      }),
      isLoading: false,
      isFetching: false,
      error: null,
      refetch: mockRefetch,
    });
    render(<Home />);
    const searchInput = screen.getByLabelText("Search the music archive");
    fireEvent.change(searchInput, { target: { value: "Signal" } });
    fireEvent.submit(searchInput.closest("form")!);

    fireEvent.click(screen.getByRole("button", { name: "Artists" }));
    fireEvent.click(screen.getByRole("button", { name: "Open artist Signal/Room" }));
    await waitFor(() => expect(screen.getAllByText("Recovered Signal").length).toBeGreaterThan(0));
    expect(screen.getAllByText("Recovered Signal").length).toBeGreaterThan(0);
    expect(screen.queryByRole("link", { name: /Signal\/Room/i })).not.toBeInTheDocument();
  });

  it("starts an archive scan after a short live-search debounce without requiring Enter", () => {
    vi.useFakeTimers();
    mockUseQuery.mockReturnValue({ data: discovery([recoveredTrack]), isLoading: false, isFetching: false, error: null, refetch: mockRefetch });
    render(<Home />);
    const searchInput = screen.getByLabelText("Search the music archive");
    fireEvent.change(searchInput, { target: { value: "Live query" } });
    expect(screen.getByRole("heading", { name: "Your room is ready." })).toBeInTheDocument();

    act(() => { vi.advanceTimersByTime(321); });
    expect(screen.getByText(/Results for “Live query”/)).toBeInTheDocument();
    vi.useRealTimers();
  });

  it("connects the tuner, Library, full-screen queue, and download history", async () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 390 });
    mockUseQuery.mockReturnValue({ data: discovery(), isLoading: false, isFetching: false, error: null, refetch: mockRefetch });
    mockTrendingUseQuery.mockReturnValue({ data: [recoveredTrack, secondTrack, tunedTrack], isLoading: false, isFetching: false, error: null });
    mockLaunchUseQuery.mockReturnValue({ data: { trendingSongs: [recoveredTrack, secondTrack, tunedTrack], artists: [], collections: [], radio: [] }, isLoading: false, error: null });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);

    render(<Home />);
    fireEvent.click(screen.getByRole("button", { name: /Play signal/i }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Recovered Signal" })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /Tuned Frequency/i }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Tuned Frequency" })).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    fireEvent.click(screen.getByRole("button", { name: "Library" }));
    expect(screen.getByText("1 saved")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Tuned Frequency" })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /Open player/i }));
    expect(screen.getByText("Up next")).toBeInTheDocument();
    expect(document.querySelector(".full-player-artwork")).toBeInTheDocument();
    expect(document.querySelector(".full-player-title")).toHaveTextContent("Tuned Frequency");
    expect(document.querySelector(".full-player-info")).toBeInTheDocument();
    expect(document.querySelector(".full-player-transfer")).toHaveTextContent("Transfer");
    expect(screen.getByLabelText("Full player progress")).toBeInTheDocument();
    expect(screen.getByLabelText("Full player volume")).toBeInTheDocument();
    expect(screen.getByLabelText("Up next queue")).toHaveTextContent("Choose another signal to extend the queue.");

    fireEvent.click(screen.getByRole("button", { name: "Download" }));
    expect(screen.getByRole("dialog", { name: "Choose download quality" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /160kbps/i }));
    fireEvent.click(screen.getByRole("button", { name: "Close full-screen player" }));
    fireEvent.click(screen.getByRole("button", { name: "Library" }));
    expect(screen.getByText(/160kbps/i)).toBeInTheDocument();
    await waitFor(() => expect(fetch).toHaveBeenCalledWith(tunedTrack.downloadUrls![0].url, expect.anything()));
    await waitFor(() => expect(clickSpy).toHaveBeenCalled());
    clickSpy.mockRestore();
  });

  it("uses the loaded media duration and never advances the queue when the progress thumb reaches its endpoint", async () => {
    mockUseQuery.mockReturnValue({ data: discovery(), isLoading: false, isFetching: false, error: null, refetch: mockRefetch });
    mockTrendingUseQuery.mockReturnValue({ data: [recoveredTrack, secondTrack], isLoading: false, isFetching: false, error: null });
    mockLaunchUseQuery.mockReturnValue({ data: { trendingSongs: [recoveredTrack, secondTrack], artists: [], collections: [], radio: [] }, isLoading: false, error: null });
    render(<Home />);

    fireEvent.click(screen.getByRole("button", { name: /Play signal/i }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Recovered Signal" })).toBeInTheDocument());
    const audio = document.querySelector("audio")!;
    Object.defineProperty(audio, "duration", { configurable: true, value: 30 });
    fireEvent.loadedMetadata(audio);
    const progress = screen.getByLabelText("Track progress") as HTMLInputElement;
    expect(Number(progress.max)).toBe(recoveredTrack.duration);
    fireEvent.change(progress, { target: { value: String(recoveredTrack.duration) } });
    fireEvent.ended(audio);

    expect(Number(progress.value)).toBeLessThan(recoveredTrack.duration);
    expect(screen.getByRole("heading", { name: "Recovered Signal" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Second Signal" })).not.toBeInTheDocument();
  });

  it("keeps all expanded receiver flows reachable in a compact viewport", async () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 390 });
    mockUseQuery.mockReturnValue({ data: discovery([recoveredTrack]), isLoading: false, isFetching: false, error: null, refetch: mockRefetch });
    mockTrendingUseQuery.mockReturnValue({ data: [tunedTrack, secondTrack, recoveredTrack], isLoading: false, isFetching: false, error: null });
    mockLaunchUseQuery.mockReturnValue({ data: { trendingSongs: [tunedTrack, secondTrack, recoveredTrack], artists: [], collections: [], radio: [] }, isLoading: false, error: null });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);

    render(<Home />);
    expect(screen.getByRole("heading", { name: "Your room is ready." })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Play signal/i }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Tuned Frequency" })).toBeInTheDocument());
    const mobileNowPlaying = screen.getByTestId("mobile-now-playing");
    expect(mobileNowPlaying).toHaveTextContent("Tuned Frequency");
    expect(mobileNowPlaying.querySelector(".mobile-player-progress-line")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mobile pause" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Mobile pause" }));
    fireEvent.click(screen.getByRole("button", { name: "More mobile receiver controls" }));
    expect(screen.getByTestId("mobile-player-control-tray")).toBeInTheDocument();
    expect(screen.getByLabelText("Mobile track progress")).toBeInTheDocument();
    expect(screen.getByLabelText("Mobile volume")).toBeInTheDocument();
    expect(screen.getByTestId("mobile-player-control-tray").querySelector('[aria-label="Save playing track"]')).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mobile mute" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Mobile next track" }));
    await waitFor(() => expect(screen.getAllByText("Second Signal").length).toBeGreaterThan(0));
    fireEvent.click(screen.getByRole("button", { name: "Mobile previous track" }));
    await waitFor(() => expect(screen.getAllByText("Tuned Frequency").length).toBeGreaterThan(0));
    fireEvent.change(screen.getByLabelText("Mobile volume"), { target: { value: "0.4" } });
    expect(screen.getByLabelText("Mobile volume")).toHaveValue("0.4");
    fireEvent.change(screen.getByLabelText("Mobile track progress"), { target: { value: "120" } });
    expect(screen.getByRole("navigation", { name: "Mobile navigation" })).toHaveClass("mobile-station-nav");
    expect(screen.getByTestId("launch-home")).toHaveClass("launch-home--receiver-safe", "launch-home--compact");

    fireEvent.click(screen.getByRole("button", { name: "Search tab" }));
    expect(screen.getByText("Search for songs, artists, albums, or playlists.")).toBeInTheDocument();
    expect(screen.getByTestId("mobile-now-playing")).toHaveTextContent("Tuned Frequency");
    expect(screen.getByRole("button", { name: "Mobile pause" })).toBeInTheDocument();
    const searchInput = screen.getByLabelText("Search the music archive");
    fireEvent.change(searchInput, { target: { value: "A.R. Rahman" } });
    fireEvent.submit(searchInput.closest("form")!);
    expect(screen.getByText(/Results for “A.R. Rahman”/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Library tab" }));
    expect(screen.getByRole("heading", { name: "Saved signals" })).toBeInTheDocument();
    expect(screen.getByTestId("mobile-now-playing")).toHaveTextContent("Tuned Frequency");
    fireEvent.click(screen.getByRole("button", { name: "History tab" }));
    expect(screen.getByRole("heading", { name: "Listening history" })).toBeInTheDocument();
    expect(screen.getByTestId("mobile-now-playing")).toHaveTextContent("Tuned Frequency");

    fireEvent.click(screen.getByRole("button", { name: "Home tab" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Tuned Frequency" })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /Open player/i }));
    expect(screen.getByText("Signal/Room · Full receiver")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Download" }));
    expect(screen.getByRole("dialog", { name: "Choose download quality" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /160kbps/i }));
    fireEvent.click(screen.getByRole("button", { name: "Close full-screen player" }));
    fireEvent.click(screen.getByRole("button", { name: "Library tab" }));
    expect(screen.getByText(/160kbps/i)).toBeInTheDocument();
  });

  it("keeps a long active title and all compact receiver controls available across section switches", async () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 390 });
    mockUseQuery.mockReturnValue({ data: discovery([longMobileTrack]), isLoading: false, isFetching: false, error: null, refetch: mockRefetch });
    mockTrendingUseQuery.mockReturnValue({ data: [longMobileTrack, secondTrack], isLoading: false, isFetching: false, error: null });
    mockLaunchUseQuery.mockReturnValue({ data: { trendingSongs: [longMobileTrack, secondTrack], artists: [], collections: [], radio: [] }, isLoading: false, error: null });

    render(<Home />);
    fireEvent.click(screen.getByRole("button", { name: /Play signal/i }));
    await waitFor(() => expect(screen.getByTestId("mobile-now-playing")).toHaveTextContent(longMobileTrack.title));

    const mobileNowPlaying = screen.getByTestId("mobile-now-playing");
    expect(mobileNowPlaying.querySelector(".mobile-player-title")).toHaveTextContent(longMobileTrack.title);
    expect(mobileNowPlaying.querySelector(".mobile-player-title")).toHaveAttribute("title", longMobileTrack.title);
    expect(mobileNowPlaying.querySelector('[aria-label="More mobile receiver controls"]')).toBeInTheDocument();
    expect(mobileNowPlaying.querySelector('[aria-label="Open full-screen player"]')).toBeInTheDocument();
    expect(mobileNowPlaying.querySelector('[aria-label="Mobile pause"]')).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Search tab" }));
    expect(screen.getByTestId("mobile-now-playing")).toHaveTextContent(longMobileTrack.title);
    fireEvent.click(screen.getByRole("button", { name: "Library tab" }));
    expect(screen.getByTestId("mobile-now-playing")).toHaveTextContent(longMobileTrack.title);
    fireEvent.click(screen.getByRole("button", { name: "History tab" }));
    expect(screen.getByTestId("mobile-now-playing")).toHaveTextContent(longMobileTrack.title);
  });

  it("expands a matching live launch-data shelf in place when Show all is selected", () => {
    mockUseQuery.mockReturnValue({ data: discovery(), isLoading: false, isFetching: false, error: null, refetch: mockRefetch });
    mockLaunchUseQuery.mockReturnValue({ data: { trendingSongs: [recoveredTrack, secondTrack, tunedTrack], artists: [], collections: [], radio: [] }, isLoading: false, error: null });
    render(<Home />);

    const songShelfShowAll = screen.getAllByRole("button", { name: "Show all" })[0]!;
    expect(songShelfShowAll).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(songShelfShowAll);
    expect(screen.getByRole("button", { name: "Show less" })).toHaveAttribute("aria-expanded", "true");
    expect(mockTrendingUseQuery).not.toHaveBeenCalled();
    expect(screen.queryByText("Search for songs, artists, albums, or playlists.")).not.toBeInTheDocument();
  });
});
