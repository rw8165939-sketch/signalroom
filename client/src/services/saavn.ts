import CryptoJS from "crypto-js";

export type Track = {
  id: string;
  title: string;
  artist: string;
  album: string;
  image: string;
  duration: number;
  language: string;
  year: string;
  audioUrl: string;
  downloadUrls?: Array<{ quality: string; url: string }>;
  catalogUrl?: string;
  source?: string;
};

export type DiscoveryItem = {
  id: string;
  title: string;
  subtitle: string;
  image: string;
  type: "song" | "artist" | "album" | "playlist";
  url: string;
  language: string;
  year: string;
};

export type DiscoveryResult = {
  topResults: DiscoveryItem[];
  artists: DiscoveryItem[];
  songs: Track[];
  albums: DiscoveryItem[];
  playlists: DiscoveryItem[];
};

type SaavnResult = {
  id?: string;
  title?: string;
  subtitle?: string;
  image?: string;
  language?: string;
  year?: string;
  more_info?: {
    duration?: string;
    album?: string;
    encrypted_media_url?: string;
  };
};

const JIOSAAVN_API = "https://www.jiosaavn.com/api.php";
const KEY = CryptoJS.enc.Utf8.parse("383465913834659138346591");

function decodeHtml(value: string) {
  if (typeof document === "undefined") return value;
  const textarea = document.createElement("textarea");
  textarea.innerHTML = value;
  return textarea.value;
}

function audioUrl(encrypted = "") {
  if (!encrypted) return "";
  try {
    const decrypted = CryptoJS.TripleDES.decrypt(
      CryptoJS.lib.CipherParams.create({ ciphertext: CryptoJS.enc.Base64.parse(encrypted) }),
      KEY,
      { mode: CryptoJS.mode.ECB, padding: CryptoJS.pad.NoPadding },
    );
    const plain = decrypted.toString(CryptoJS.enc.Utf8).replace(/\0/g, "").trim();
    return plain.replace("_96", "_160");
  } catch {
    return "";
  }
}

function toTrack(song: SaavnResult): Track {
  return {
    id: song.id ?? crypto.randomUUID(),
    title: decodeHtml(song.title ?? "Untitled signal"),
    artist: decodeHtml((song.subtitle ?? "Unknown artist").split(" - ")[0]),
    album: decodeHtml(song.more_info?.album ?? "Single transmission"),
    image: (song.image ?? "").replace(/50x50|150x150/g, "500x500"),
    duration: Number(song.more_info?.duration ?? 0),
    language: song.language ?? "",
    year: song.year ?? "",
    audioUrl: audioUrl(song.more_info?.encrypted_media_url),
    downloadUrls: [],
  };
}

async function requestSaavn<T>(params: Record<string, string>) {
  const query = new URLSearchParams({
    __call: "search.getResults",
    _format: "json",
    _marker: "0",
    api_version: "4",
    ctx: "web6dot0",
    ...params,
  });
  const url = `${JIOSAAVN_API}?${query.toString()}`;

  // Preserve the supplied ZIP's browser strategy: request JioSaavn directly,
  // then retry through AllOrigins only when the browser blocks the cross-origin call.
  try {
    const response = await fetch(url);
    if (response.ok) return (await response.json()) as T;
  } catch {
    // Some browsers reject the upstream cross-origin request; a CORS-readable mirror is used as fallback.
  }

  const proxyResponse = await fetch(`https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`);
  if (!proxyResponse.ok) throw new Error("The music archive is unavailable right now.");
  return (await proxyResponse.json()) as T;
}

export async function searchSaavn(query: string, limit = 14): Promise<Track[]> {
  const payload = await requestSaavn<{ results?: SaavnResult[] }>({ q: query, p: "0", n: String(limit) });
  return (payload.results ?? []).map(toTrack).filter((track) => track.title && track.audioUrl);
}

export function secondsToClock(value = 0) {
  const seconds = Math.max(0, Math.floor(value));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
