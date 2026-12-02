import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { GPX_MIME, isGpxTrack } from "./media";

const MAX_BYTES = 50 * 1024 * 1024;
const EXTENSIONS = new Map([
  ["image/jpeg", ".jpg"], ["image/png", ".png"], ["image/webp", ".webp"],
  ["image/gif", ".gif"], ["image/heic", ".heic"], ["video/mp4", ".mp4"],
  ["video/quicktime", ".mov"], ["video/webm", ".webm"], [GPX_MIME, ".gpx"],
]);

export function uploadDir() {
  return path.resolve(process.env.UPLOAD_DIR ?? "./uploads");
}

const MAX_FILES = 10;

/** Writes raw bytes into UPLOAD_DIR under a fresh unique name; returns the public URL path. */
async function writeUpload(data: Buffer, ext: string): Promise<string> {
  const name = `${Date.now()}-${randomBytes(6).toString("hex")}${ext}`;
  await mkdir(uploadDir(), { recursive: true });
  await writeFile(path.join(uploadDir(), name), data);
  return `/uploads/${name}`;
}

/** Saves one proof file; returns public URL path or null if no file given. Throws on invalid file. */
async function saveProof(file: File | null): Promise<string | null> {
  if (!file || file.size === 0) return null;
  if (file.size > MAX_BYTES) throw new Error("Файл больше 50 МБ");
  const mime = isGpxTrack(file.name, file.type) ? GPX_MIME : file.type;
  return saveProofBytes(Buffer.from(await file.arrayBuffer()), mime);
}

/** Saves several proof files; returns their public URL paths. Throws on invalid file. */
export async function saveProofs(files: File[]): Promise<string[]> {
  const real = files.filter((f) => f.size > 0);
  if (real.length > MAX_FILES) throw new Error(`Не больше ${MAX_FILES} файлов за раз`);
  const urls: string[] = [];
  for (const file of real) {
    const url = await saveProof(file);
    if (url) urls.push(url);
  }
  return urls;
}

/** Saves already-downloaded bytes (Telegram media) as a proof file; returns the public URL path. */
export async function saveProofBytes(data: Buffer, mime: string): Promise<string> {
  if (data.length === 0) throw new Error("Пустой файл");
  if (data.length > MAX_BYTES) throw new Error("Файл больше 50 МБ");
  const ext = EXTENSIONS.get(mime);
  if (!ext) throw new Error("Можно приложить фото (jpg, png, webp, gif, heic), видео (mp4, mov, webm) или трек GPX");
  return writeUpload(data, ext);
}

export { isVideoUrl } from "@/lib/media";
