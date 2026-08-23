import "@testing-library/jest-dom/vitest";
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DiscoveryResult, Track } from "@/services/saavn";
import Home from "./Home";

const { mockUseQuery, mockCollectionUseQuery, mockTrendingUseQuery, mockRefetch } = vi.hoisted(() => ({
  mockUseQuery: vi.fn(),
  mockCollectionUseQuery: vi.fn(),
  mockTrendingUseQuery: vi.fn(),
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
    expect(screen.getByText("Receiver idle")).toBeInTheDocument();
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
    expect(screen.getByRole("heading", { name: "Tune into something worth keeping." })).toBeInTheDocument();

    act(() => { vi.advanceTimersByTime(321); });
    expect(screen.getByText(/Results for “Live query”/)).toBeInTheDocument();
    vi.useRealTimers();
  });

  it("connects the tuner, Library, full-screen queue, and download history", async () => {
    mockUseQuery.mockReturnValue({ data: discovery(), isLoading: false, isFetching: false, error: null, refetch: mockRefetch });
    mockTrendingUseQuery.mockReturnValue({ data: [recoveredTrack, secondTrack, tunedTrack], isLoading: false, isFetching: false, error: null });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);

    render(<Home />);
    fireEvent.click(screen.getByRole("button", { name: /Play signal/i }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Recovered Signal" })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /CH 02.*Bollywood flow/i }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Tuned Frequency" })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /CH 01.*Fresh finds/i }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Recovered Signal" })).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText("Tune frequency"), { target: { value: "96.3" } });
    await waitFor(() => expect(screen.getByRole("heading", { name: "Tuned Frequency" })).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: /Save to shelf/i }));
    fireEvent.click(screen.getByRole("button", { name: "Library" }));
    expect(screen.getByText("1 saved")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    fireEvent.click(screen.getByRole("button", { name: /Play signal/i }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Recovered Signal" })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /CH 02.*Bollywood flow/i }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Tuned Frequency" })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /Open player/i }));
    expect(screen.getByText("Up next")).toBeInTheDocument();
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
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);

    render(<Home />);
    expect(screen.getByRole("heading", { name: "Tune into something worth keeping." })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Play signal/i }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Tuned Frequency" })).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: "Search tab" }));
    expect(screen.getByText("Search for songs, artists, albums, or playlists.")).toBeInTheDocument();
    expect(screen.getByText("Receiver idle")).toBeInTheDocument();
    const searchInput = screen.getByLabelText("Search the music archive");
    fireEvent.change(searchInput, { target: { value: "A.R. Rahman" } });
    fireEvent.submit(searchInput.closest("form")!);
    expect(screen.getByText(/Results for “A.R. Rahman”/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Library tab" }));
    expect(screen.getByRole("heading", { name: "Saved signals" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "History tab" }));
    expect(screen.getByRole("heading", { name: "Listening history" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Home tab" }));
    fireEvent.click(screen.getByRole("button", { name: /Play signal/i }));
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
});
