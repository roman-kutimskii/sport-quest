import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { GET } from "@/app/uploads/[name]/route";
import { saveProofs } from "./upload";

vi.mock("@/lib/auth", () => ({ getCurrentUser: async () => ({ id: "participant" }) }));

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "sq-upload-"));
  vi.stubEnv("UPLOAD_DIR", dir);
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true });
});

async function fetchProof(file: File) {
  const [url] = await saveProofs([file]);
  return GET(new Request(new URL(url, "http://localhost")), {
    params: Promise.resolve({ name: path.basename(url) }),
  });
}

it.each([
  ["ski-track.GPX", "application/octet-stream"],
  ["ski-track", "application/gpx+xml"],
])("serves %s as a GPX download with the original bytes", async (name, type) => {
  const track = '<?xml version="1.0"?>\r\n<gpx version="1.1"><trk><name>Лыжня</name></trk></gpx>\r\n';
  const response = await fetchProof(new File([track], name, { type }));
  expect(response.status).toBe(200);
  expect(response.headers.get("Content-Disposition")).toMatch(/^attachment\b/i);
  expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
  expect(Buffer.from(await response.arrayBuffer())).toEqual(Buffer.from(track));
});

it("serves image proofs inline", async () => {
  const response = await fetchProof(new File(["photo"], "photo.jpg", { type: "image/jpeg" }));
  expect(response.headers.get("Content-Type")).toBe("image/jpeg");
  expect(response.headers.get("Content-Disposition") ?? "").not.toMatch(/attachment/i);
  expect(await response.text()).toBe("photo");
});
