import { searchArchive, type SaavnTrack } from "./saavn";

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
  source: "iTunes preview" | "JioSaavn stream";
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

function normalizeMatch(value: string) {
  return value.toLocaleLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function chooseArchiveMatch(track: TrendingTrack, candidates: SaavnTrack[]) {
  const title = normalizeMatch(track.title);
  const artist = normalizeMatch(track.artist);
  return candidates.find(candidate => {
    const candidateTitle = normalizeMatch(candidate.title);
    const candidateArtist = normalizeMatch(candidate.artist);
    return (candidateTitle.includes(title) || title.includes(candidateTitle))
      && (candidateArtist.includes(artist) || artist.includes(candidateArtist));
  }) ?? candidates[0];
}

export async function enrichTrendingWithArchive(
  tracks: TrendingTrack[],
  lookup: (query: string, limit: number) => Promise<SaavnTrack[]> = searchArchive,
): Promise<TrendingTrack[]> {
  return Promise.all(tracks.map(async track => {
    try {
      const match = chooseArchiveMatch(track, await lookup(`${track.title} ${track.artist}`, 3));
      if (!match?.audioUrl) return track;
      return {
        ...track,
        audioUrl: match.audioUrl,
        downloadUrls: match.downloadUrls,
        source: "JioSaavn stream" as const,
      };
    } catch {
      return track;
    }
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
  const tracks = await enrichTrendingWithArchive(mapTrendingResults(payload.results ?? []));
  cached = { tracks, expiresAt: Date.now() + CACHE_MS };
  return tracks;
}
