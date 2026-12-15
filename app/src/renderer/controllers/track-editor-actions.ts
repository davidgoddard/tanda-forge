import type { TrackRow } from "../../shared/types.js";
import type { OutputMode, SearchTab } from "../state/renderer-ui-store.js";
import type { queryRendererElements } from "../modules/renderer-elements.js";
import { removeEditorSearchFragment, resolveTrackEditorFieldSearch } from "../modules/track-editor-view.js";
import type { createBpmController } from "./bpm-controller.js";
import type { createTrackEditorDraftController } from "./track-editor-draft-controller.js";

interface TrackEditorActions {
  elements: Pick<ReturnType<typeof queryRendererElements>,
    "trackEditor" | "trackEditorSaveBtn" | "trackEditorDeleteBtn" | "trackEditorCloseBtn" | "searchInput">;
  trackEditorDraft: Pick<ReturnType<typeof createTrackEditorDraftController>,
    "initialize" | "track" | "getTrackEditorFieldQueryValue" | "getEditedBpm"
    | "getTrackEditorDraftPayload" | "confirmTrackEditorDiscardIfDirty" | "fillTrackEditorFields" | "syncEnergyBaseline">;
  getBpmController: () => ReturnType<typeof createBpmController> | null;
  getMode: () => OutputMode;
  t: (key: string, params?: Record<string, string | number>) => string;
  setStatus: (message: string) => void;
  searchByStyle: (style: string, query: string) => void;
  runSearchQuery: (query: string, allowEmpty?: boolean, tab?: SearchTab, preserveEnergySearch?: boolean) => void;
  searchByEnergy: (targets: {
    kinetic: number;
    expressive: number;
  }) => void;
  resetEnergyFields: () => void;
  clearSearchWithoutRefresh: () => void;
  showDeleteTrackModal: () => Promise<boolean | null>;
  closeEditor: () => void;
  updateTrackCaches: (track: TrackRow) => void;
  refreshAfterSave: () => Promise<void>;
  refreshAfterDelete: () => Promise<void>;
}

export const initializeTrackEditorActions = (deps: TrackEditorActions) => {
  const { trackEditorSaveBtn } = deps.elements;
  const editorSearchFragments = new Map<string, string>();
  deps.trackEditorDraft.initialize();
  const closeEditor = () => {
    editorSearchFragments.clear();
    deps.clearSearchWithoutRefresh();
    deps.closeEditor();
  };
  deps.elements.trackEditor?.addEventListener("click", (event) => {
    const target = event.target as HTMLElement | null;
    if (target?.closest("#track-editor-reset")) {
      editorSearchFragments.clear();
      deps.clearSearchWithoutRefresh();
      deps.resetEnergyFields();
      deps.trackEditorDraft.syncEnergyBaseline();
      return;
    }
    const energyButton = target?.closest<HTMLButtonElement>("#track-editor-energy-search");
    if (energyButton) {
      const kinetic = Number(document.querySelector<HTMLInputElement>("#track-editor-energy-kinetic")?.value);
      const expressive = Number(document.querySelector<HTMLInputElement>("#track-editor-energy-expressive")?.value);
      if ([kinetic, expressive].every(Number.isFinite)) {
        deps.searchByEnergy({ kinetic, expressive });
      }
      return;
    }
    const button = target?.closest<HTMLButtonElement>(
      "button.track-editor-search-field[data-track-editor-search-field]",
    );
    if (!button || !deps.elements.searchInput) {
      return;
    }
    const field = button.dataset.trackEditorSearchField;
    if (!field) {
      return;
    }
    const queryWithoutPreviousFieldValue = removeEditorSearchFragment(
      deps.elements.searchInput.value,
      editorSearchFragments.get(field),
    );
    const search = resolveTrackEditorFieldSearch(
      field, deps.trackEditorDraft.getTrackEditorFieldQueryValue(field), queryWithoutPreviousFieldValue,
    );
    if (!search) return;
    if (search.kind === "style") {
      deps.searchByStyle(search.style, deps.elements.searchInput.value);
      return;
    }
    editorSearchFragments.set(field, search.fragment);
    if (search.forceTracks) {
      deps.runSearchQuery(search.query, true, "search-tracks", true);
    } else {
      deps.runSearchQuery(search.query, true, undefined, true);
    }
  });
  deps.elements.trackEditorDeleteBtn?.addEventListener("click", async () => {
    const track = deps.trackEditorDraft.track;
    if (!window.tanda || !track) return;
    const removeFile = await deps.showDeleteTrackModal();
    if (removeFile === null) return;
    try {
      const result = await window.tanda.deleteTrack({ id: track.id, removeFile });
      if (!result.ok) {
        deps.setStatus(deps.t("statusTrackDeleteFailed"));
        return;
      }
      closeEditor();
      deps.setStatus(result.fileRemovalError
        ? deps.t("statusTrackDeletedFileFailed", { message: result.fileRemovalError })
        : result.fileRemoved ? deps.t("statusTrackDeletedWithFile") : deps.t("statusTrackDeleted"));
      await deps.refreshAfterDelete();
    } catch {
      deps.setStatus(deps.t("statusTrackDeleteFailed"));
    }
  });
  deps.elements.trackEditorCloseBtn?.addEventListener("click", async () => {
    if (!(await deps.trackEditorDraft.confirmTrackEditorDiscardIfDirty())) {
      return;
    }
    closeEditor();
  });
  trackEditorSaveBtn?.addEventListener("click", async () => {
    if (!window.tanda || !deps.trackEditorDraft.track || trackEditorSaveBtn.disabled) {
      return;
    }
    const payload = deps.trackEditorDraft.getTrackEditorDraftPayload();
    if (!payload) {
      return;
    }
    trackEditorSaveBtn.disabled = true;
    try {
      const editedBpm = deps.trackEditorDraft.getEditedBpm(payload.bpm);
      const correction = await deps.getBpmController()?.correction(editedBpm);
      if (correction?.cancelled) return;
      const bpmController = deps.getBpmController();
      const updated = await window.tanda.updateTrack({ ...payload, bpm: editedBpm,
        kineticEnergy: payload.kineticEnergy,
        expressiveEnergy: payload.expressiveEnergy,
        genre: bpmController ? bpmController.editedStyle() : payload.genre,
        ...(correction && "derivedBpm" in correction ? { derivedBpm: correction.derivedBpm } : {}),
      });
      if (!updated) {
        deps.setStatus(deps.t("statusTrackUpdateFailed"));
        return;
      }
      deps.updateTrackCaches(updated);
      deps.setStatus(deps.t("statusTrackUpdated"));
      if (deps.getMode() === "edit") {
        await deps.getBpmController()?.load(updated.id);
        deps.trackEditorDraft.track = { ...updated };
        deps.trackEditorDraft.fillTrackEditorFields(updated);
      } else {
        closeEditor();
      }
      await deps.refreshAfterSave();
    } catch {
      deps.setStatus(deps.t("statusTrackUpdateFailed"));
    } finally {
      trackEditorSaveBtn.disabled = false;
    }
  });
};
