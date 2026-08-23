import type { Express, Request, Response } from "express";

const MAX_DOWNLOAD_BYTES = 30 * 1024 * 1024;
const ALLOWED_HOSTS = ["saavncdn.com", "audio-ssl.itunes.apple.com", "audio.itunes.apple.com"];

function isAllowedMediaUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && ALLOWED_HOSTS.some(host => url.hostname === host || url.hostname.endsWith(`.${host}`));
  } catch {
    return false;
  }
}

function safeFilename(value: unknown) {
  const requested = typeof value === "string" ? value : "signal-room-track.mp3";
  const clean = requested.replace(/[^a-zA-Z0-9._()\- ]/g, "").trim().slice(0, 160);
  return clean || "signal-room-track.mp3";
}

export function registerDownloadProxy(app: Express) {
  app.get("/api/download", async (req: Request, res: Response) => {
    const audioUrl = typeof req.query.url === "string" ? req.query.url : "";
    if (!isAllowedMediaUrl(audioUrl)) {
      res.status(400).json({ error: "Unsupported audio source." });
      return;
    }

    try {
      const upstream = await fetch(audioUrl, {
        headers: { "User-Agent": "Mozilla/5.0 SignalRoom/1.0", Accept: "audio/mpeg,audio/*;q=0.9,*/*;q=0.1" },
        signal: AbortSignal.timeout(25_000),
      });
      if (!upstream.ok) {
        res.status(502).json({ error: "The audio source could not be downloaded." });
        return;
      }

      const contentLength = Number(upstream.headers.get("content-length") ?? 0);
      if (contentLength > MAX_DOWNLOAD_BYTES) {
        res.status(413).json({ error: "This audio file is too large to download here." });
        return;
      }

      const buffer = Buffer.from(await upstream.arrayBuffer());
      if (buffer.byteLength > MAX_DOWNLOAD_BYTES) {
        res.status(413).json({ error: "This audio file is too large to download here." });
        return;
      }

      res.setHeader("Content-Type", upstream.headers.get("content-type") || "audio/mpeg");
      res.setHeader("Content-Length", buffer.byteLength);
      res.setHeader("Content-Disposition", `attachment; filename="${safeFilename(req.query.name)}"`);
      res.setHeader("Cache-Control", "no-store");
      res.send(buffer);
    } catch {
      res.status(504).json({ error: "The audio source did not respond in time." });
    }
  });
}
