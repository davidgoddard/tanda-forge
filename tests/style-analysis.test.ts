import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseEngineResult, runEngine } from "../app/src/main/style/engine";

const response = {
  schema: 1, engineVersion: "0.53.0", modelVersion: "test",
  policy: "cap-5", candidate: "math-fusion", reason: "test", reportedBpm: 64.3,
};

describe("Tango Audio Engine response", () => {
  it.each(["tango", "vals", "milonga", "review"])("accepts %s", (label) => {
    expect(parseEngineResult(JSON.stringify({ ...response, label })).label).toBe(label);
  });
  it("continues to accept the 0.52 engine contract", () => {
    expect(parseEngineResult(JSON.stringify({ ...response, engineVersion: "0.52.0", label: "tango" })))
      .toMatchObject({ engineVersion: "0.52.0", label: "tango" });
  });
  it.each([{ schema: 2 }, { engineVersion: "0.54.0" }, { policy: "other" },
    { reportedBpm: "64" }, { label: "waltz" }])("rejects incompatible fields %j", (changes) => {
    expect(() => parseEngineResult(JSON.stringify({ ...response, label: "tango", ...changes }))).toThrow();
  });
  it("rejects malformed output", () => {
    expect(() => parseEngineResult("invalid JSON")).toThrow();
  });
});

describe("engine process lifecycle", () => {
  it("handles missing executables", async () => {
    await expect(runEngine(path.resolve("nonexistent-engine"), "audio.wav", "ffmpeg",
      new AbortController().signal)).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("passes arguments literally and stops a cancelled or timed-out process", async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "tanda-engine-"));
    try {
      const file = path.join(directory, "mock éngine.cjs");
      await writeFile(file, `
        if (process.argv.slice(2).join("|") !== "--policy|cap-5|--ffmpeg|separate path & ñ") process.exit(1);
        console.log(${JSON.stringify(JSON.stringify({ ...response, label: "review" }))});
      `);
      const controller = new AbortController();
      await expect(runEngine(process.execPath, file, "separate path & ñ", controller.signal))
        .resolves.toMatchObject({ label: "review" });
      await writeFile(file, "setInterval(() => {}, 1000);");
      const running = runEngine(process.execPath, file, "ffmpeg", controller.signal);
      controller.abort();
      await expect(running).rejects.toThrow("cancelled");
      await expect(runEngine(process.execPath, file, "ffmpeg", new AbortController().signal, 30))
        .rejects.toThrow("timed out");
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
