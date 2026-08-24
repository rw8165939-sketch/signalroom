import { searchDiscovery, toTrack, type RawSong, type SaavnTrack } from "./saavn";

const LAUNCH_URL = "https://www.jiosaavn.com/api.php?__call=webapi.getLaunchData&is_server_side_load=true&api_version=4&_format=json&_marker=0&ctx=web6dot0";
const CACHE_MS = 5 * 60 * 1000;

type RawLaunchItem = RawSong & {
  subtitle?: string;
  type?: string;
  perma_url?: string;
  more_info?: RawSong["more_info"] & {
    query?: string;
    station_display_text?: string;
    description?: string;
    language?: string;
    artistMap?: {
      primary_artists?: Array<{ id?: string; name?: string; image?: string }>;
      artists?: Array<{ id?: string; name?: string; image?: string }>;
    };
  };
};

type RawLaunchData = {
  new_trending?: RawLaunchItem[];
  new_albums?: RawLaunchItem[];
  artist_recos?: RawLaunchItem[];
  radio?: RawLaunchItem[];
};

export type LaunchShelfCard = {
  id: string;
  title: string;
  subtitle: string;
  image: string;
  kind: "artist" | "album" | "playlist" | "radio";
  language: string;
  year: string;
};

export type LaunchQueueInput = {
  kind: "artist" | "radio";
  id: string;
  title: string;
  language: string;
};

export type LaunchHome = {
  trendingSongs: SaavnTrack[];
  artists: LaunchShelfCard[];
  collections: LaunchShelfCard[];
  radio: LaunchShelfCard[];
};

let cached: { expiresAt: number; home: LaunchHome } | null = null;

function decodeHtml(value = "") {
  return value.replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&amp;/g, "&");
}

function normalizeImage(value = "") {
  return value.replace(/50x50|150x150/g, "500x500");
}

function uniqueTracks(items: RawLaunchItem[]) {
  const seen = new Set<string>();
  return items.map(toTrack).filter(track => {
    if (!track.id || !track.audioUrl || seen.has(track.id)) return false;
    seen.add(track.id);
    return true;
  });
}

function toCard(item: RawLaunchItem, kind: LaunchShelfCard["kind"]): LaunchShelfCard {
  const artists = item.more_info?.artistMap?.primary_artists ?? item.more_info?.artistMap?.artists ?? [];
  const artistNames = artists.map(artist => decodeHtml(artist.name ?? "").trim()).filter(Boolean).slice(0, 2).join(", ");
  return {
    id: item.id ?? `${kind}-${item.title ?? crypto.randomUUID()}`,
    title: decodeHtml(item.title ?? "Untitled signal"),
    subtitle: decodeHtml(item.subtitle || item.more_info?.station_display_text || artistNames || (kind === "radio" ? "Live radio" : kind)),
    image: normalizeImage(item.image),
    kind,
    language: item.language || item.more_info?.language || "hindi",
    year: item.year ?? "",
  };
}

function artistsFromTrending(items: RawLaunchItem[]) {
  const seen = new Set<string>();
  const cards: LaunchShelfCard[] = [];
  for (const item of items) {
    const artistMap = item.more_info?.artistMap;
    const artists = artistMap?.primary_artists ?? artistMap?.artists ?? [];
    for (const artist of artists) {
      const title = decodeHtml(artist.name ?? "").trim();
      const key = title.toLocaleLowerCase();
      if (!title || seen.has(key)) continue;
      seen.add(key);
      cards.push({
        id: artist.id || `launch-artist:${key}`,
        title,
        subtitle: "Artist radio",
        image: normalizeImage(artist.image || item.image),
        kind: "artist" as const,
        language: item.language || item.more_info?.language || "hindi",
        year: "",
      });
    }
  }
  return cards;
}

export function mapLaunchData(payload: RawLaunchData): LaunchHome {
  const launchItems = [...(payload.new_trending ?? []), ...(payload.new_albums ?? [])];
  const trendingSongs = uniqueTracks(launchItems.filter(item => item.type === "song"));
  const collectionItems = launchItems
    .filter(item => item.type === "album" || item.type === "playlist")
    .map(item => toCard(item, item.type === "playlist" ? "playlist" : "album"));
  const seenCollections = new Set<string>();
  const collections = collectionItems.filter(item => !seenCollections.has(item.id) && Boolean(seenCollections.add(item.id)));
  const recommendedArtists = (payload.artist_recos ?? []).map(item => toCard(item, "artist"));
  const artists = recommendedArtists.length ? recommendedArtists : artistsFromTrending(launchItems.filter(item => item.type === "song"));
  const radio = (payload.radio ?? []).map(item => toCard(item, "radio"));
  return { trendingSongs, artists, collections, radio };
}

export async function getLaunchHome() {
  if (cached && cached.expiresAt > Date.now()) return cached.home;
  const response = await fetch(LAUNCH_URL, {
    headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0 SignalRoom/1.0" },
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error("Live discovery is temporarily unavailable.");
  const home = mapLaunchData(await response.json() as RawLaunchData);
  cached = { expiresAt: Date.now() + CACHE_MS, home };
  return home;
}

async function callLaunchApi(call: string, params: Record<string, string>) {
  const search = new URLSearchParams({ __call: call, _format: "json", _marker: "0", api_version: "4", ctx: "web6dot0", ...params });
  const response = await fetch(`https://www.jiosaavn.com/api.php?${search}`, {
    headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0 SignalRoom/1.0" },
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error("Live station is temporarily unavailable.");
  const text = await response.text();
  return text ? JSON.parse(text) as Record<string, unknown> : {};
}

function playableTracks(items: unknown) {
  return Array.isArray(items) ? uniqueTracks(items as RawLaunchItem[]) : [];
}

function stationTracks(payload: Record<string, unknown>) {
  if (payload.song && typeof payload.song === "object") return playableTracks([payload.song]);
  const songs = Object.entries(payload)
    .filter(([key]) => key !== "stationid")
    .map(([, value]) => value && typeof value === "object" ? (value as { song?: unknown }).song : null)
    .filter(Boolean);
  return playableTracks(songs);
}

export async function loadLaunchQueue(input: LaunchQueueInput) {
  if (input.kind === "artist") {
    if (input.id.startsWith("launch-artist:")) {
      const home = await getLaunchHome();
      const artistName = input.title.toLocaleLowerCase();
      const tracks = home.trendingSongs.filter(track => track.artist.toLocaleLowerCase().includes(artistName));
      if (!tracks.length) throw new Error("No playable launch tracks are available for this artist right now.");
      return { label: input.title, tracks, source: "launch-artist" as const };
    }
    const payload = await callLaunchApi("artist.getArtistPageDetails", { artistId: input.id });
    const tracks = playableTracks(payload.topSongs);
    if (!tracks.length) throw new Error("No playable tracks are available for this artist right now.");
    return { label: input.title, tracks, source: "artist" as const };
  }

  try {
    const station = await callLaunchApi("webradio.createFeaturedStation", { name: input.title, language: input.language || "hindi" });
    const stationId = typeof station.stationid === "string" ? station.stationid : "";
    if (!stationId) throw new Error("Station creation returned no id.");
    const payload = await callLaunchApi("webradio.getSong", { stationid: stationId, k: "12", next: "1" });
    const tracks = stationTracks(payload);
    if (tracks.length) return { label: input.title, tracks, source: "station" as const };
  } catch {
    // Some regional station names cannot be created. Fall back to a real archive
    // query for the selected station title rather than recycling the Home queue.
  }

  const fallback = await searchDiscovery(input.title, 12, "songs");
  if (!fallback.songs.length) throw new Error("No playable tracks are available for this station right now.");
  return { label: input.title, tracks: fallback.songs, source: "station-search" as const };
}
