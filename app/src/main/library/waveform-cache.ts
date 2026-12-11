import { mkdir, readFile, stat } from "node:fs/promises";
import { dirname } from "node:path";
import { renderWaveformPng } from "./analysis";

export const createWaveformCache = (render = renderWaveformPng) => {
  const inFlight = new Map<string, Promise<void>>();

  const generate = (source: string, output: string) => {
    const existing = inFlight.get(output);
    if (existing) return existing;
    const pending = (async () => {
      await mkdir(dirname(output), { recursive: true });
      await render(source, output);
    })().finally(() => { inFlight.delete(output); });
    inFlight.set(output, pending);
    return pending;
  };

  const read = async (source: string, output: string) => {
    const cached = await stat(output).catch(() => null);
    const pending = inFlight.get(output);
    if (pending) {
      await pending;
    } else if (!cached?.isFile() || cached.size <= 100) {
      await generate(source, output);
    }
    return `data:image/png;base64,${await readFile(output, "base64")}`;
  };

  return { generate, read };
};
