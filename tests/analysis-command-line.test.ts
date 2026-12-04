import { describe, expect, it } from "vitest";

import {
  SILENCE_DETECT_NOISE_DB,
  buildCommandLine,
  buildCombinedAnalysisWaveformArgs,
  buildSilenceDetectFilter,
  deriveTrimOffsetsFromSilence,
  formatCommandAttemptErrors,
  parseAudioCodec,
  parseSilenceDetectOutput,
} from "../app/src/main/library/analysis";

describe("buildCommandLine", () => {
  it("quotes arguments with spaces and apostrophes for shell reuse", () => {
    expect(
      buildCommandLine("/usr/local/bin/ffmpeg", [
        "-i",
        "/tmp/O'Connor Test/input song.mp3",
        "-af",
        "acompressor=threshold=-32dB:ratio=4",
        "/tmp/output file.wav",
      ]),
    ).toBe(
      "/usr/local/bin/ffmpeg -i '/tmp/O'\\''Connor Test/input song.mp3' -af acompressor=threshold=-32dB:ratio=4 '/tmp/output file.wav'",
    );
  });

  it("preserves the primary command error when a fallback also fails", () => {
    expect(
      formatCommandAttemptErrors(
        new Error("decoder rejected original file"),
        new Error("spawn ffmpeg ENOENT"),
      ),
    ).toBe(
      "Primary error: decoder rejected original file\nFallback error: spawn ffmpeg ENOENT",
    );
  });

  it("uses a conservative silence threshold for end-trim detection", () => {
    expect(SILENCE_DETECT_NOISE_DB).toBe(-60);
    expect(buildSilenceDetectFilter()).toBe("silencedetect=noise=-60dB:d=0.2");
  });

  it("reads the selected audio codec from ffprobe JSON", () => {
    expect(parseAudioCodec('{"streams":[{"codec_name":"alac","codec_type":"audio"}]}')).toBe("alac");
    expect(parseAudioCodec('{"streams":[{"codec_name":"AAC","codec_type":"audio"}]}')).toBe("aac");
    expect(parseAudioCodec('{"streams":[]}')).toBeNull();
    expect(parseAudioCodec("not json")).toBeNull();
  });

  it("builds one decode graph for analysis and the existing waveform output", () => {
    const args = buildCombinedAnalysisWaveformArgs("/music/tango.flac", "/tmp/wave.png");
    expect(args.filter((value) => value === "-i")).toHaveLength(1);
    expect(args).toContain("/music/tango.flac");
    expect(args).toContain("/tmp/wave.png");
    expect(args.join(" ")).toContain("asplit=2");
    expect(args.join(" ")).toContain(
      "silencedetect=noise=-60dB:d=0.2,loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json",
    );
    expect(args.join(" ")).toContain("showwavespic=s=1200x240:colors=white");
  });

  it("parses multiple silence sections from ffmpeg output", () => {
    expect(
      parseSilenceDetectOutput(
        "[silencedetect] silence_start: 0\n[silencedetect] silence_end: 0.42 | silence_duration: 0.42\n[silencedetect] silence_start: 198.1\n[silencedetect] silence_end: 201.0 | silence_duration: 2.9\n",
      ),
    ).toEqual({
      silenceStarts: [0, 198.1],
      silenceEnds: [0.42, 201.0],
    });
  });

  it("trims only from truly trailing silence, not an earlier quiet passage", () => {
    expect(
      deriveTrimOffsetsFromSilence(220000, [0, 20.2, 218.7], [0.5, 21.1, 220.0]),
    ).toEqual({
      startOffsetMs: 500,
      endTrimMs: 1300,
    });
  });

  it("treats silence starting within the first 200 ms as leading silence", () => {
    expect(
      deriveTrimOffsetsFromSilence(185969, [0.160068], [3.661769]),
    ).toEqual({
      startOffsetMs: 3662,
      endTrimMs: 0,
    });
  });

  it("does not trim as leading silence when it starts after 200 ms", () => {
    expect(
      deriveTrimOffsetsFromSilence(185969, [0.201], [3.661769]),
    ).toEqual({
      startOffsetMs: 0,
      endTrimMs: 0,
    });
  });

  it("does not shorten the track when the last silence ends well before the file end", () => {
    expect(
      deriveTrimOffsetsFromSilence(220000, [0, 20.2], [0.5, 21.1]),
    ).toEqual({
      startOffsetMs: 500,
      endTrimMs: 0,
    });
  });
});
