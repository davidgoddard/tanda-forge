import { expect, it, vi } from "vitest";
import { initializeTrackEditorActions } from "../app/src/renderer/controllers/track-editor-actions";
import type { TrackRow } from "../app/src/shared/types";

it("keeps Save disabled until dependent views finish refreshing", async () => {
  const track = { id: "track" } as TrackRow;
  const save = { disabled: false, addEventListener: vi.fn() };
  const updateTrack = vi.fn().mockResolvedValue(track);
  let finishRefresh!: () => void;
  const refreshAfterSave = vi.fn(() => new Promise<void>((resolve) => {
    finishRefresh = resolve;
  }));
  vi.stubGlobal("window", { tanda: { updateTrack } });
  try {
    initializeTrackEditorActions({
      elements: {
        trackEditorSaveBtn: save as unknown as HTMLButtonElement,
        trackEditor: null,
        trackEditorDeleteBtn: null,
        trackEditorCloseBtn: null,
        searchInput: null,
      },
      trackEditorDraft: {
        track,
        initialize: vi.fn(),
        getTrackEditorFieldQueryValue: vi.fn(),
        getEditedBpm: vi.fn().mockReturnValue(65),
        getTrackEditorDraftPayload: vi.fn().mockReturnValue({ id: track.id, bpm: 65 }),
        confirmTrackEditorDiscardIfDirty: vi.fn(),
        fillTrackEditorFields: vi.fn(),
      },
      getBpmController: () => null,
      getMode: () => "edit",
      t: (key) => key,
      setStatus: vi.fn(),
      searchByStyle: vi.fn(),
      runSearchQuery: vi.fn(),
      showDeleteTrackModal: vi.fn(),
      closeEditor: vi.fn(),
      updateTrackCaches: vi.fn(),
      refreshAfterSave,
      refreshAfterDelete: vi.fn(),
    });
    const onSave = save.addEventListener.mock.calls[0][1];
    const saving = onSave();
    await vi.waitFor(() => expect(refreshAfterSave).toHaveBeenCalledOnce());
    expect(save.disabled).toBe(true);
    await onSave();
    expect(updateTrack).toHaveBeenCalledOnce();
    finishRefresh();
    await saving;
    expect(save.disabled).toBe(false);
  } finally {
    vi.unstubAllGlobals();
  }
});
