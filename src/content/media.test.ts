import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { images, rooms, videos } from "./media";

const publicDir = join(__dirname, "..", "..", "public");

describe("media manifest", () => {
  it("references only files that exist", () => {
    const paths = [...Object.values(images), ...Object.values(videos)].map((m) => m.src);
    const missing = paths.filter((p) => !existsSync(join(publicDir, p)));
    expect(missing).toEqual([]);
  });

  it("never reuses one room's clip for another room", () => {
    const clips = rooms.flatMap((r) => (r.video ? [videos[r.video].src] : []));
    expect(new Set(clips).size).toBe(clips.length);
  });

  it("uses a poster that exists for every video", () => {
    for (const v of Object.values(videos)) expect(images[v.posterId]).toBeDefined();
  });
});
