import CryptoJS from "crypto-js";

export type SaavnTrack = {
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
};

export type SaavnDiscoveryItem = {
  id: string;
  title: string;
  subtitle: string;
  image: string;
  type: "song" | "artist" | "album" | "playlist";
  url: string;
  language: string;
  year: string;
};

export type SaavnDiscovery = {
  topResults: SaavnDiscoveryItem[];
  artists: SaavnDiscoveryItem[];
  songs: SaavnTrack[];
  albums: SaavnDiscoveryItem[];
  playlists: SaavnDiscoveryItem[];
};

export type RawSong = {
  id?: string;
  title?: string;
  subtitle?: string;
  image?: string;
  language?: string;
  year?: string;
  type?: string;
  perma_url?: string;
  more_info?: { duration?: string; album?: string; encrypted_media_url?: string };
};

type RawArtist = {
  id?: string;
  name?: string;
  role?: string;
  image?: string;
  type?: string;
  perma_url?: string;
};

const JIOSAAVN_API = "https://www.jiosaavn.com/api.php";
const KEY = CryptoJS.enc.Utf8.parse("383465913834659138346591");
const DIRECT_TIMEOUT_MS = 8_000;
const FALLBACK_TIMEOUT_MS = 4_500;
const USER_AGENTS = [
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15",
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
];

function decodeHtml(value: string) {
  return value.replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&amp;/g, "&");
}

function decryptAudioUrl(encrypted = "") {
  if (!encrypted) return "";
  try {
    const decrypted = CryptoJS.TripleDES.decrypt(
      CryptoJS.lib.CipherParams.create({ ciphertext: CryptoJS.enc.Base64.parse(encrypted) }),
      KEY,
      { mode: CryptoJS.mode.ECB, padding: CryptoJS.pad.NoPadding },
    );
    return decrypted.toString(CryptoJS.enc.Utf8).replace(/[\x00-\x1F\x7F]+$/g, "").trim().replace("_96", "_160");
  } catch {
    return "";
  }
}

export function buildDownloadUrls(streamUrl: string) {
  if (!streamUrl.includes("saavncdn.com")) return [];
  return ["320kbps", "160kbps", "96kbps"].map(quality => ({
    quality,
    url: streamUrl.replace(/_(?:12|48|96|160|320)(?=\.[^./?]+(?:[?#]|$))/, `_${quality.replace("kbps", "")}`),
  }));
}

export function toTrack(song: RawSong): SaavnTrack {
  const streamUrl = decryptAudioUrl(song.more_info?.encrypted_media_url);
  return {
    id: song.id ?? crypto.randomUUID(),
    title: decodeHtml(song.title ?? "Untitled signal"),
    artist: decodeHtml((song.subtitle ?? "Unknown artist").split(" - ")[0]),
    album: decodeHtml(song.more_info?.album ?? "Single transmission"),
    image: (song.image ?? "").replace(/50x50|150x150/g, "500x500"),
    duration: Number(song.more_info?.duration ?? 0),
    language: song.language ?? "",
    year: song.year ?? "",
    audioUrl: streamUrl,
    downloadUrls: buildDownloadUrls(streamUrl),
  };
}

function toDiscoveryItem(item: RawSong | RawArtist, fallbackType: SaavnDiscoveryItem["type"]): SaavnDiscoveryItem {
  const raw = item as RawSong;
  const artist = item as RawArtist;
  const type = item.type === "artist" || item.type === "album" || item.type === "playlist" || item.type === "song" ? item.type : fallbackType;
  return {
    id: item.id ?? crypto.randomUUID(),
    title: decodeHtml(raw.title ?? artist.name ?? "Untitled result"),
    subtitle: decodeHtml(raw.subtitle ?? artist.role ?? (type === "playlist" ? "Playlist" : type === "album" ? "Album" : "Artist")),
    image: (item.image ?? "").replace(/50x50|150x150/g, "500x500"),
    type,
    url: raw.perma_url ?? artist.perma_url ?? "",
    language: raw.language ?? "",
    year: raw.year ?? "",
  };
}

async function getJson<T>(url: string, timeoutMs: number) {
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "User-Agent": USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)] ?? USER_AGENTS[0],
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`Archive returned ${response.status}`);
  return (await response.json()) as T;
}

function buildSearchUrl(call: string, query: string, limit: number) {
  const params = new URLSearchParams({
    __call: call, _format: "json", _marker: "0", api_version: "4", ctx: "web6dot0", q: query, p: "0", n: String(limit),
  });
  return `${JIOSAAVN_API}?${params.toString()}`;
}

function buildDetailUrl(call: string, key: "albumid" | "listid", id: string) {
  const params = new URLSearchParams({
    __call: call, _format: "json", _marker: "0", api_version: "4", ctx: "web6dot0", [key]: id,
  });
  return `${JIOSAAVN_API}?${params.toString()}`;
}

async function loadWithFallback<T>(url: string, errorMessage: string): Promise<T> {
  try {
    return await getJson<T>(url, DIRECT_TIMEOUT_MS);
  } catch (directError) {
    try {
      return await getJson<T>(`https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`, FALLBACK_TIMEOUT_MS);
    } catch {
      throw new Error(errorMessage, { cause: directError });
    }
  }
}

async function searchEndpoint<T>(call: string, query: string, limit: number): Promise<T[]> {
  const payload = await loadWithFallback<{ results?: T[] }>(
    buildSearchUrl(call, query, limit),
    "Search is temporarily unavailable. Please retry in a moment.",
  );
  return payload.results ?? [];
}

export async function searchArchive(query: string, limit: number): Promise<SaavnTrack[]> {
  const songs = await searchEndpoint<RawSong>("search.getResults", query, limit);
  return songs.map(toTrack).filter(track => track.title && track.audioUrl);
}

export async function searchDiscovery(query: string, limit: number, tab: "all" | "songs" | "albums" | "artists" | "playlists" = "all"): Promise<SaavnDiscovery> {
  if (tab === "all" || tab === "songs") {
    const songsRaw = await searchEndpoint<RawSong>("search.getResults", query, limit);
    const songs = songsRaw.map(toTrack).filter(track => track.title && track.audioUrl);
    return {
      topResults: tab === "all" && songsRaw[0] ? [toDiscoveryItem(songsRaw[0], "song")] : [],
      artists: [],
      songs,
      albums: [],
      playlists: [],
    };
  }

  if (tab === "artists") {
    const artists = (await searchEndpoint<RawArtist>("search.getArtistResults", query, 18)).map(item => toDiscoveryItem(item, "artist"));
    return { topResults: [], artists, songs: [], albums: [], playlists: [] };
  }

  if (tab === "albums") {
    const albums = (await searchEndpoint<RawSong>("search.getAlbumResults", query, 18)).map(item => toDiscoveryItem(item, "album"));
    return { topResults: [], artists: [], songs: [], albums, playlists: [] };
  }

  const playlists = (await searchEndpoint<RawSong>("search.getPlaylistResults", query, 18)).map(item => toDiscoveryItem(item, "playlist"));
  return { topResults: [], artists: [], songs: [], albums: [], playlists };
}

export async function loadCollectionTracks(type: "album" | "playlist", id: string): Promise<SaavnTrack[]> {
  const detailUrl = type === "album"
    ? buildDetailUrl("content.getAlbumDetails", "albumid", id)
    : buildDetailUrl("playlist.getDetails", "listid", id);
  const payload = await loadWithFallback<{ list?: RawSong[]; songs?: RawSong[]; contents?: RawSong[] }>(
    detailUrl,
    "This collection is temporarily unavailable. Please retry in a moment.",
  );
  return (payload.list ?? payload.songs ?? payload.contents ?? []).map(toTrack).filter(track => track.title && track.audioUrl);
}
