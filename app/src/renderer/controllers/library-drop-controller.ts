import type { PlaylistItem,TandaDraft } from "../domain.js";
import { cloneTanda } from "../modules/tanda-draft-ownership.js";
import { type RightPanelTab } from "../../shared/state/renderer-ui-store.js";

type TrackRow = import("../../shared/types").TrackRow;

interface LibraryDropControllerDependencies {
  readonly resolveTrackById: (trackId: string) => TrackRow | null;
  readonly isPlaylistIndexLocked: (index: number) => boolean;
  readonly setStatus: (message: string) => void;
  readonly t: (key: string, params?: Record<string, string | number>) => string;
  readonly playlistItems: (PlaylistItem | null)[];
  readonly normalizePlaylist: () => void;
  readonly renderPlaylist: () => void;
  readonly addTrackToClipboard: (track: TrackRow) => void;
  readonly activatePanelTab: (panel: Element | null, tabId: string) => void;
  readonly clipPanel: Element | null;
  readonly appendTrackToPlaylist: (track: TrackRow, options?: { allowStyleMismatch?: boolean; forcedIndex?: number; }) => void;
  readonly playlistPanel: Element | null;
  readonly removeClipboardTrack: (trackId: string) => void;
  readonly renderClipboard: () => Promise<void>;
  readonly markPlaylistPulse: (index: number) => void;
  readonly resolveTandaDraft: (tandaId: string) => TandaDraft | null;
  readonly createPlaceholderTanda: (tandaId: string) => TandaDraft;
  clipboardTandas: TandaDraft[];
  readonly selectedTandaId: string | null;
  readonly tandaDrafts: TandaDraft[];
  readonly addTrackToTanda: (tandaId: string | null, track: TrackRow, options?: { hostTab?: RightPanelTab; }) => boolean;
}

export const createLibraryDropController = (deps: LibraryDropControllerDependencies) => {
  const parseDragData = (event: DragEvent) => {
    if (!event.dataTransfer) {
      return null;
    }
    const raw = event.dataTransfer.getData("application/x-tanda-track");
    if (!raw) {
      return null;
    }
    try {
      return JSON.parse(raw) as {
        trackId: string;
        context: "search" | "clipboard" | "playlist";
        index?: string;
      };
    } catch {
      return null;
    }
  };

  const handleDropToClipboard = (event: DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const payload = parseDragData(event);
    if (!payload) {
      return;
    }
    const track = deps.resolveTrackById(payload.trackId);
    if (!track) {
      return;
    }
    if (payload.context === "playlist" && payload.index) {
      const sourceIndex = Number.parseInt(payload.index, 10);
      if (!Number.isNaN(sourceIndex) && deps.isPlaylistIndexLocked(sourceIndex)) {
        deps.setStatus(deps.t("statusPlaylistLocked"));
        return;
      }
      if (!Number.isNaN(sourceIndex) && deps.playlistItems[sourceIndex]) {
        deps.playlistItems[sourceIndex] = null;
        deps.normalizePlaylist();
        deps.renderPlaylist();
      }
    }
    if (payload.context === "clipboard") {
      return;
    }
    deps.addTrackToClipboard(track);
    deps.activatePanelTab(deps.clipPanel, "clip-tracks");
  };

  const handleDropToPlaylist = (event: DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const payload = parseDragData(event);
    if (!payload) {
      return;
    }
    const track = deps.resolveTrackById(payload.trackId);
    if (!track) {
      return;
    }
    const targetRow = (event.target as HTMLElement | null)?.closest<HTMLElement>(
      ".list-row",
    );
    const targetIndex = targetRow?.dataset.index
      ? Number.parseInt(targetRow.dataset.index, 10)
      : null;
    const sourceIndex =
      payload.context === "playlist" && payload.index
        ? Number.parseInt(payload.index, 10)
        : null;

    if (Number.isFinite(targetIndex) && targetIndex !== null) {
      if (deps.isPlaylistIndexLocked(targetIndex)) {
        deps.setStatus(deps.t("statusPlaylistLocked"));
        return;
      }
    }
    if (Number.isFinite(sourceIndex) && sourceIndex !== null) {
      if (deps.isPlaylistIndexLocked(sourceIndex)) {
        deps.setStatus(deps.t("statusPlaylistLocked"));
        return;
      }
    }

    if (targetIndex === null || Number.isNaN(targetIndex)) {
      deps.appendTrackToPlaylist(track);
      deps.activatePanelTab(deps.playlistPanel, "playlist-tab");
      if (payload.context === "clipboard") {
        deps.removeClipboardTrack(payload.trackId);
        deps.renderClipboard();
      } else if (
        payload.context === "playlist" &&
        sourceIndex !== null &&
        !Number.isNaN(sourceIndex)
      ) {
        if (deps.playlistItems[sourceIndex]) {
          deps.playlistItems[sourceIndex] = null;
        }
      }
      deps.normalizePlaylist();
      deps.renderPlaylist();
      return;
    }

    const replaced = deps.playlistItems[targetIndex];
    deps.playlistItems[targetIndex] = { kind: "track", track };
    deps.markPlaylistPulse(targetIndex);

    if (payload.context === "playlist" && sourceIndex !== null) {
      if (!Number.isNaN(sourceIndex) && sourceIndex !== targetIndex) {
        deps.playlistItems[sourceIndex] = replaced ?? null;
      }
    } else if (payload.context === "clipboard") {
      deps.removeClipboardTrack(payload.trackId);
      if (replaced?.kind === "track") {
        deps.addTrackToClipboard(replaced.track);
      } else if (replaced?.kind === "tanda") {
        const tanda =
          deps.resolveTandaDraft(replaced.tandaId) ??
          deps.createPlaceholderTanda(replaced.tandaId);
        deps.clipboardTandas = [...deps.clipboardTandas, cloneTanda(tanda)];
        deps.renderClipboard();
      }
    } else if (payload.context === "search" && replaced?.kind === "track") {
      deps.addTrackToClipboard(replaced.track);
    } else if (payload.context === "search" && replaced?.kind === "tanda") {
      const tanda =
        deps.resolveTandaDraft(replaced.tandaId) ??
        deps.createPlaceholderTanda(replaced.tandaId);
      deps.clipboardTandas = [...deps.clipboardTandas, cloneTanda(tanda)];
      deps.renderClipboard();
    }

    deps.normalizePlaylist();
    deps.activatePanelTab(deps.playlistPanel, "playlist-tab");
    deps.renderPlaylist();
    deps.renderClipboard();
  };

  const handleDropToTanda = (event: DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const payload = parseDragData(event);
    if (!payload) {
      return;
    }
    const track = deps.resolveTrackById(payload.trackId);
    if (!track) {
      return;
    }
    const directTarget = (event.target as HTMLElement | null)?.closest<HTMLElement>(
      ".tanda-card",
    );
    const pointTarget = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>(".tanda-card");
    const fallbackId = deps.selectedTandaId ?? deps.tandaDrafts[0]?.id ?? null;
    const targetTandaId =
      directTarget?.dataset.tandaId ??
      pointTarget?.dataset.tandaId ??
      fallbackId;
    const added = deps.addTrackToTanda(targetTandaId ?? null, track);
    if (!added) {
      deps.setStatus(deps.t("statusNoTandaSelected"));
    }
  };

  return { handleDropToTanda, handleDropToPlaylist, handleDropToClipboard };
};
