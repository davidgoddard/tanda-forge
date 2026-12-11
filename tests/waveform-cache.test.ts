import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { createWaveformCache } from "../app/src/main/library/waveform-cache";

it("shares one render across concurrent requests and reuses the cached file", async () => {
  const root = await mkdtemp(join(tmpdir(), "tanda-waveform-"));
  try {
    const output = join(root, "cache", "track.png");
    const bytes = Buffer.alloc(128, 1);
    const render = vi.fn(async (_source: string, destination: string) => {
      await writeFile(destination, bytes);
    });
    const cache = createWaveformCache(render);
    const url = `data:image/png;base64,${bytes.toString("base64")}`;
    const [first, second] = await Promise.all([
      cache.read("track.wav", output),
      cache.read("track.wav", output),
      cache.generate("track.wav", output),
    ]);
    expect(first).toBe(url);
    expect(second).toBe(url);
    expect(await cache.read("track.wav", output)).toBe(url);
    expect(render).toHaveBeenCalledOnce();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it("releases a failed render so it can be retried", async () => {
  const root = await mkdtemp(join(tmpdir(), "tanda-waveform-"));
  try {
    const output = join(root, "track.png");
    const render = vi.fn(async (_source: string, destination: string) => {
      await writeFile(destination, Buffer.alloc(128));
    }).mockRejectedValueOnce(new Error("render failed"));
    const cache = createWaveformCache(render);
    await expect(cache.generate("track.wav", output)).rejects.toThrow("render failed");
    await expect(cache.generate("track.wav", output)).resolves.toBeUndefined();
    expect(render).toHaveBeenCalledTimes(2);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
