import { expect, it, vi } from "vitest";
import { createPlaylistPersistenceController } from "../app/src/renderer/controllers/playlist-persistence-controller";

it.each(["playing", "paused"] as const)("blocks importing while playback is %s", async (status) => {
  const importPlaylistData = vi.fn();
  const controller = createPlaylistPersistenceController({
    playlistPlayback: { status },
  } as Parameters<typeof createPlaylistPersistenceController>[0]);
  const addEventListener = vi.fn();
  const setStatus = vi.fn();
  vi.stubGlobal("window", { tanda: { importPlaylistData } });
  try {
    controller.initializeTransferActions({
      playlistImportBtn: { addEventListener } as unknown as HTMLButtonElement,
      playlistSaveBtn: null,
      playlistSaveCortinasInput: null,
      playlistTransferResult: { textContent: "" } as HTMLDivElement,
    }, {
      t: (key) => key,
      setStatus,
      refreshViews: vi.fn(),
      showPlaylist: vi.fn(),
    });
    await addEventListener.mock.calls[0][1]();
    expect(setStatus).toHaveBeenCalledWith("statusPlaylistImportDuringPlayback");
    expect(importPlaylistData).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});
