import { expect, it, vi } from "vitest";
import { createPlaylistTandaEdits } from "../app/src/renderer/controllers/playlist-tanda-edits";
import { createPlaylistTrackEdits } from "../app/src/renderer/controllers/playlist-track-edits";
import type { TrackRow } from "../app/src/shared/types";

it("rejects both track and tanda edits to a live-locked slot before writing", () => {
  const setSlot = vi.fn();
  const setStatus = vi.fn();
  const shared = {
    getItems: () => [null],
    isPlaylistIndexLocked: () => true,
    normalizePlaylist: vi.fn(),
    getPlaylistTargetIndex: () => null,
    getOpenPlaylistTandaIndex: () => null,
    setSlot,
    setStatus,
    t: (key: string) => key,
  };
  const trackEdits = createPlaylistTrackEdits({
    ...shared, getPlaylistTrackTargetIndex: () => null,
  } as Parameters<typeof createPlaylistTrackEdits>[0]);
  const tandaEdits = createPlaylistTandaEdits(
    shared as Parameters<typeof createPlaylistTandaEdits>[0],
  );

  trackEdits.appendTrackToPlaylist({ id: "track" } as TrackRow, { forcedIndex: 0 });
  expect(tandaEdits.placeTandaInPlaylistSlot("tanda", 0)).toBe(false);
  expect(setStatus.mock.calls).toEqual([["statusPlaylistLocked"], ["statusPlaylistLocked"]]);
  expect(setSlot).not.toHaveBeenCalled();
});

it("checks the slot lock again when an override is confirmed", () => {
  let locked = false;
  let confirmOverride: (() => void) | undefined;
  const setSlot = vi.fn();
  const setStatus = vi.fn();
  const edits = createPlaylistTandaEdits({
    getItems: () => [null],
    isPlaylistIndexLocked: () => locked,
    resolveTandaDraft: () => ({ id: "tanda" }),
    validateTandaForSlot: () => ({ ok: false, reason: "style", rule: { count: 3 } }),
    showAlertAction: (_message: string, _label: string, confirm: () => void) => {
      confirmOverride = confirm;
    },
    getSequenceLabel: () => "Tango",
    getTandaSequenceLabel: () => "Milonga",
    t: (key: string) => key,
    setStatus,
    setSlot,
  } as Parameters<typeof createPlaylistTandaEdits>[0]);

  expect(edits.placeTandaInPlaylistSlot("tanda", 0)).toBe(false);
  expect(confirmOverride).toBeTypeOf("function");
  locked = true;
  confirmOverride?.();
  expect(setSlot).not.toHaveBeenCalled();
  expect(setStatus).toHaveBeenCalledWith("statusPlaylistLocked");
});

it("can batch playlist tanda placement without rendering each slot", () => {
  const renderPlaylist = vi.fn();
  const showPlaylistPanel = vi.fn();
  const markPlaylistPulse = vi.fn();
  const setSlot = vi.fn();
  const normalizePlaylist = vi.fn();
  const edits = createPlaylistTandaEdits({
    getItems: () => [null],
    isPlaylistIndexLocked: () => false,
    resolveTandaDraft: () => ({ id: "tanda", trackSlots: ["track"], styles: ["Other - Pop"] }),
    validateTandaForSlot: () => ({ ok: true, rule: null }),
    setSlot,
    normalizePlaylist,
    renderPlaylist,
    showPlaylistPanel,
    markPlaylistPulse,
  } as unknown as Parameters<typeof createPlaylistTandaEdits>[0]);

  expect(edits.placeTandaInPlaylistSlot("tanda", 0, { deferUi: true })).toBe(true);
  expect(setSlot).toHaveBeenCalledOnce();
  expect(normalizePlaylist).toHaveBeenCalledOnce();
  expect(renderPlaylist).not.toHaveBeenCalled();
  expect(showPlaylistPanel).not.toHaveBeenCalled();
  expect(markPlaylistPulse).not.toHaveBeenCalled();
});
