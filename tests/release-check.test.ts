import { describe, expect, it, vi } from "vitest";
import {
  compareReleaseVersions,
  getReleaseUpdateInfo,
  getEngineRelease,
  isSupportedReleaseUrl,
  normalizeReleaseVersion,
  RELEASES_PAGE_URL,
} from "../app/src/main/release-check";

describe("release check", () => {
  it("finds published engine pre-releases with assets and excludes drafts", async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      json: async () => [
        { tag_name: "v0.53.0", draft: true },
        { tag_name: "v0.51.0", draft: false, assets: [] },
        { tag_name: "v0.52.0", draft: false, prerelease: true, assets: [{ name: "engine.zip" }] },
      ],
    }));
    await expect(getEngineRelease("0.5.4", fetchImpl)).resolves.toEqual({ version: "0.52.0", hasDownloads: true });
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://api.github.com/repos/davidgoddard/tango-audio-engine/releases", expect.anything(),
    );
    await expect(getEngineRelease("0.5.4", async () => ({
      ok: true, json: async () => [{ tag_name: "v0.52.0", assets: [] }],
    }))).resolves.toEqual({ version: "0.52.0", hasDownloads: false });
    await expect(getEngineRelease("0.5.4", async () => ({
      ok: false, json: async () => ({}),
    }))).resolves.toBeNull();
  });
  it("normalizes GitHub-style tag names", () => {
    expect(normalizeReleaseVersion(" v0.3.12 ")).toBe("0.3.12");
  });

  it("compares stable and prerelease versions correctly", () => {
    expect(compareReleaseVersions("0.3.12", "0.3.11")).toBeGreaterThan(0);
    expect(compareReleaseVersions("0.3.12", "0.3.12")).toBe(0);
    expect(compareReleaseVersions("0.3.12", "0.3.13")).toBeLessThan(0);
    expect(compareReleaseVersions("0.3.12", "0.3.12-beta.1")).toBeGreaterThan(0);
  });

  it("returns update info when GitHub reports a newer release", async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      if (url.includes("/releases/latest")) {
        return {
          ok: true,
          json: async () => ({ tag_name: "v0.3.13" }),
        };
      }
      return {
        ok: true,
        json: async () => [{ name: "v0.3.12" }],
      };
    });

    await expect(
      getReleaseUpdateInfo("0.3.12", {
        fetchImpl,
        timeoutMs: 100,
      }),
    ).resolves.toEqual({
      currentVersion: "0.3.12",
      latestVersion: "0.3.13",
      releasesUrl: RELEASES_PAGE_URL,
    });
  });

  it("falls back to tags when the latest release endpoint is unavailable", async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      if (url.includes("/releases/latest")) {
        return {
          ok: false,
          json: async () => ({}),
        };
      }
      return {
        ok: true,
        json: async () => [{ name: "v0.3.14" }],
      };
    });

    await expect(
      getReleaseUpdateInfo("0.3.12", {
        fetchImpl,
        timeoutMs: 100,
      }),
    ).resolves.toEqual({
      currentVersion: "0.3.12",
      latestVersion: "0.3.14",
      releasesUrl: RELEASES_PAGE_URL,
    });
  });

  it("returns null when the current version is already up to date", async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      if (url.includes("/releases/latest")) {
        return {
          ok: true,
          json: async () => ({ tag_name: "v0.3.12" }),
        };
      }
      return {
        ok: true,
        json: async () => [{ name: "v0.3.12" }],
      };
    });

    await expect(
      getReleaseUpdateInfo("0.3.12", {
        fetchImpl,
        timeoutMs: 100,
      }),
    ).resolves.toBeNull();
  });

  it("only allows GitHub release URLs for the configured repo", () => {
    expect(isSupportedReleaseUrl("https://github.com/davidgoddard/tanda-forge/releases/")).toBe(
      true,
    );
    expect(
      isSupportedReleaseUrl(
        "https://github.com/davidgoddard/tanda-forge/releases/tag/v0.3.13",
      ),
    ).toBe(true);
    expect(isSupportedReleaseUrl("https://example.com/releases")).toBe(false);
  });
});
