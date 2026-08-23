export type TrendingTrack = {
  id: string;
  title: string;
  artist: string;
  album: string;
  image: string;
  duration: number;
  language: string;
  year: string;
  audioUrl: string;
  downloadUrls: Array<{ quality: string; url: string }>;
  catalogUrl: string;
  source: "iTunes preview";
};

type ITunesResult = {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  artworkUrl100?: string;
  trackTimeMillis?: number;
  primaryGenreName?: string;
  releaseDate?: string;
  previewUrl?: string;
  trackViewUrl?: string;
  collectionViewUrl?: string;
};

const TOP_TEN_URL = "https://itunes.apple.com/search?term=bollywood+top+tracks&country=IN&media=music&limit=10";
const CACHE_MS = 60 * 60 * 1000;
let cached: { expiresAt: number; tracks: TrendingTrack[] } | null = null;

export function mapTrendingResults(results: ITunesResult[]): TrendingTrack[] {
  return results.slice(0, 10).map((track, index) => ({
    id: `itunes-${track.trackId ?? index}`,
    title: track.trackName ?? "Untitled transmission",
    artist: track.artistName ?? "Unknown artist",
    album: track.collectionName ?? "Single transmission",
    image: (track.artworkUrl100 ?? "").replace("100x100", "600x600"),
    duration: Math.round((track.trackTimeMillis ?? 0) / 1000),
    language: track.primaryGenreName ?? "Music",
    year: track.releaseDate?.slice(0, 4) ?? "",
    audioUrl: track.previewUrl ?? "",
    downloadUrls: track.previewUrl ? [{ quality: "Preview", url: track.previewUrl }] : [],
    catalogUrl: track.trackViewUrl ?? track.collectionViewUrl ?? "",
    source: "iTunes preview",
  }));
}

export async function getDailyTop10() {
  if (cached && cached.expiresAt > Date.now()) return cached.tracks;

  const response = await fetch(TOP_TEN_URL, {
    headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0 SignalRoom/1.0" },
    signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok) throw new Error("The daily top 10 is temporarily unavailable.");

  const payload = (await response.json()) as { results?: ITunesResult[] };
  const tracks = mapTrendingResults(payload.results ?? []);
  cached = { tracks, expiresAt: Date.now() + CACHE_MS };
  return tracks;
}
