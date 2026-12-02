// Client-safe helpers; `@/lib/upload` pulls in node:fs and must stay server-only.
export function isVideoUrl(url: string) {
  return /\.(mp4|mov|webm)$/i.test(url);
}

export const GPX_MIME = "application/gpx+xml";

export function isGpxTrack(name?: string | null, mime?: string | null) {
  return /\.gpx$/i.test(name ?? "") || mime?.toLowerCase() === GPX_MIME;
}
