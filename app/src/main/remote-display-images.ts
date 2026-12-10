import { spawn } from "node:child_process";
import type { FileHandle } from "node:fs/promises";
import { getResolvedFfmpegPath } from "./library/analysis";

// Decode outside Electron's main process, with one decoder/filter thread.
export const resizeDisplayImage = (file: FileHandle, width: number, height: number): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    const child = spawn(getResolvedFfmpegPath(), [
      "-hide_banner", "-loglevel", "error", "-threads", "1", "-filter_threads", "1",
      "-i", "pipe:3", "-an", "-frames:v", "1", "-vf",
      `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}`,
      "-threads", "1", "-f", "image2pipe", "-vcodec", "mjpeg", "-q:v", "3", "pipe:1",
    ], { stdio: ["ignore", "pipe", "ignore", file.fd], windowsHide: true });
    const chunks: Buffer[] = [];
    let size = 0;
    let failure: Error | undefined;
    const timer = setTimeout(() => {
      failure = new Error("Display image resize timed out");
      child.kill();
    }, 20_000);
    child.stdout!.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > 20 * 1024 * 1024) {
        failure = new Error("Display image exceeds output limit");
        child.kill();
      } else chunks.push(chunk);
    });
    child.once("error", (error) => { clearTimeout(timer); reject(error); });
    child.once("close", (code) => {
      clearTimeout(timer);
      if (failure || code !== 0 || !size) reject(failure ?? new Error("Display image resize failed"));
      else resolve(Buffer.concat(chunks));
    });
  });
