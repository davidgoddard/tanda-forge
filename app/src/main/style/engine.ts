import { execFile, spawn } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";

export const ENGINE_VERSION = "0.53.0";
export const SUPPORTED_ENGINE_VERSIONS = ["0.52.0", ENGINE_VERSION] as const;
export const isEngineVersionSupported = (version: string) =>
  (SUPPORTED_ENGINE_VERSIONS as readonly string[]).includes(version);
export class EngineValidationError extends Error {
  constructor(message: string, readonly version: string) { super(message); }
}
export type EngineResult = {
  schema: 1;
  engineVersion: string;
  modelVersion: string;
  label: "tango" | "vals" | "milonga" | "review";
  reason: string;
  reportedBpm: number | null;
  diagnostics?: {
    observable?: boolean;
    acousticOK?: boolean;
    power?: number[];
    pulseAttack?: {
      onset?: { contrast?: number; sharpness?: number; broadband?: number; coverage?: number };
    };
  };
};

export function parseEngineResult(stdout: string): EngineResult {
  const result = JSON.parse(stdout);
  if (!result || result.schema !== 1 || !isEngineVersionSupported(result.engineVersion) ||
      result.policy !== "cap-5" || result.candidate !== "math-fusion" ||
      !["tango", "vals", "milonga", "review"].includes(result.label) ||
      typeof result.modelVersion !== "string" || !result.modelVersion ||
      typeof result.reason !== "string" ||
      (result.reportedBpm !== null &&
        (!Number.isFinite(result.reportedBpm) || result.reportedBpm <= 0))) {
    throw new Error("Incompatible Tango Audio Engine response");
  }
  return result;
}

const probe = promisify(execFile);
export async function validateEngine(executable: string, ffmpeg: string) {
  if (!path.isAbsolute(executable)) throw new Error("Select a Tango Audio Engine executable");
  const options = { timeout: 5000, maxBuffer: 65536, windowsHide: true };
  const { stdout } = await probe(executable, ["--version"], options);
  const version = /^tango-audio-engine (\d+\.\d+\.\d+(?:[-+][\w.+-]+)?)(?: \([^\r\n]*\))?$/.exec(stdout.trim())?.[1];
  if (!version) throw new Error("Unrecognized Tango Audio Engine version");
  if (!isEngineVersionSupported(version)) {
    throw new EngineValidationError(
      `Expected Tango Audio Engine ${SUPPORTED_ENGINE_VERSIONS.join(" or ")}`,
      version,
    );
  }
  try {
    await probe(ffmpeg, ["-version"], options);
  } catch (error) {
    throw new EngineValidationError(error instanceof Error ? error.message : String(error), version);
  }
  return version;
}

export function runEngine(executable: string, filename: string, ffmpeg: string, signal: AbortSignal,
  timeoutMs = 300000, includeDiagnostics = false): Promise<EngineResult> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(new Error("Analysis cancelled")); return; }
    const windows = process.platform === "win32";
    const child = spawn(executable, [filename, "--policy", "cap-5", "--ffmpeg", ffmpeg,
      ...(includeDiagnostics ? ["--diagnostics"] : [])], {
      detached: !windows, windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
    });
    let failure: Error | undefined;
    let output = "";
    child.stdout.setEncoding("utf8");
    child.stderr.resume();
    const terminate = (message: string) => {
      if (failure) return;
      failure = new Error(message);
      if (!child.pid) return;
      if (windows) {
        execFile("taskkill.exe", ["/pid", String(child.pid), "/t", "/f"],
          { windowsHide: true, timeout: 5000 }, (error) => { if (error) child.kill(); });
      } else {
        try { process.kill(-child.pid, "SIGKILL"); } catch { child.kill("SIGKILL"); }
      }
    };
    const abort = () => terminate("Analysis cancelled");
    const timeout = setTimeout(() => terminate("Audio analysis timed out"), timeoutMs);
    signal.addEventListener("abort", abort, { once: true });
    child.stdout.on("data", (chunk: string) => {
      if (failure) return;
      output += chunk;
      if (output.length > 262144) terminate("Audio analysis output exceeded its limit");
    });
    child.once("error", (error) => { failure ??= error; });
    child.once("close", (code) => {
      clearTimeout(timeout);
      signal.removeEventListener("abort", abort);
      try {
        if (failure) throw failure;
        if (code !== 0) {
          let detail: unknown;
          try { detail = JSON.parse(output)?.error; } catch { /* exit code suffices */ }
          throw new Error(typeof detail === "string" ? detail : `Engine exited with code ${code}`);
        }
        resolve(parseEngineResult(output));
      } catch (error) { reject(error); }
    });
  });
}
