import type { PlaylistItem,TandaDraft } from "../domain.js";
import { type SequenceEntry } from "../../shared/playlist-sequence.js";
import { resolveTandaPlaylistDestination } from "../../shared/playlist-flow.js";
import { type RightPanelTab } from "../state/renderer-ui-store.js";

interface PlaylistTandaEditsDependencies {
  readonly ensureTandaDraft: (tanda: TandaDraft, origin?: TandaDraft["origin"]) => void;
  readonly hasDesignerDraft: (id: string) => boolean;
  readonly getOpenPlaylistTandaIndex: () => number | null;
  readonly getItems: () => readonly (PlaylistItem | null)[];
  readonly setSlot: (index: number, item: PlaylistItem | null) => void;
  readonly resolveTandaDraft: (tandaId: string) => TandaDraft | null;
  readonly finalizeTandaDraft: (tanda: TandaDraft, returnTab?: RightPanelTab | null) => void;
  readonly clearPlaylistOpenTanda: () => void;
  readonly normalizePlaylist: () => void;
  readonly getPlaylistTargetIndex: () => number | null;
  readonly retainAndCenterTarget: (index: number) => void;
  readonly isPlaylistIndexLocked: (index: number) => boolean;
  readonly setStatus: (message: string) => void;
  readonly t: (key: string, params?: Record<string, string | number>) => string;
  readonly validateTandaForSlot: (tanda: TandaDraft, slotIndex: number) => { ok: boolean; rule: null; reason?: undefined; trackCount?: undefined; } | { ok: boolean; rule: SequenceEntry; reason: "style" | "count" | undefined; trackCount: number; };
  readonly showAlertAction: (message: string, actionLabel: string, onAction: () => void) => void;
  readonly getSequenceLabel: (rule: SequenceEntry) => string;
  readonly getTandaSequenceLabel: (tanda: TandaDraft) => string;
  readonly showPlaylistPanel: () => void;
  readonly markPlaylistPulse: (index: number) => void;
  readonly renderPlaylist: () => void;
}

export const createPlaylistTandaEdits = (deps: PlaylistTandaEditsDependencies) => {
  const addTandaToPlaylist = (tandaId: string, source?: TandaDraft | null) => {
    if (source) {
      deps.ensureTandaDraft(source);
    }
    if (!deps.hasDesignerDraft(tandaId)) {
      return;
    }
    const openIndex = deps.getOpenPlaylistTandaIndex();
    if (openIndex !== null) {
      const openItem = deps.getItems()[openIndex];
      if (openItem?.kind === "tanda") {
        const openTanda = deps.resolveTandaDraft(openItem.tandaId);
        if (openTanda) {
          deps.finalizeTandaDraft(openTanda, "playlist-tab");
        }
      }
      deps.clearPlaylistOpenTanda();
    }
    deps.normalizePlaylist();
    const targetIndex = deps.getPlaylistTargetIndex();
    const insertIndex = resolveTandaPlaylistDestination(targetIndex, deps.getItems());
    if (insertIndex === deps.getItems().length) {
      deps.setSlot(insertIndex, null);
    }
    const placed = placeTandaInPlaylistSlot(tandaId, insertIndex);
    if (placed && targetIndex !== null) {
      deps.retainAndCenterTarget(targetIndex);
    }
  };

  const placeTandaInPlaylistSlot = (
    tandaId: string,
    index: number,
    options?: {
      allowStyleMismatch?: boolean;
      allowCountMismatch?: boolean;
      deferUi?: boolean;
    },
  ) => {
    if (index < 0 || index >= deps.getItems().length) {
      return false;
    }
    if (deps.isPlaylistIndexLocked(index)) {
      deps.setStatus(deps.t("statusPlaylistLocked"));
      return false;
    }
    const tanda = deps.resolveTandaDraft(tandaId);
    if (tanda) {
      const validation = deps.validateTandaForSlot(tanda, index);
      if (!validation.ok && validation.rule) {
        if (validation.reason === "count" && !options?.allowCountMismatch) {
          deps.showAlertAction(
            deps.t("confirmPlaylistSequenceOverride", {
              rule: deps.getSequenceLabel(validation.rule),
              expected: validation.rule.count,
              count: validation.trackCount ?? 0,
            }),
            deps.t("allowOverride"),
            () => {
              placeTandaInPlaylistSlot(tandaId, index, {
                ...options,
                allowCountMismatch: true,
              });
            },
          );
          return false;
        } else if (validation.reason === "style" && !options?.allowStyleMismatch) {
          deps.showAlertAction(
            deps.t("confirmPlaylistSequenceStyleOverride", {
              rule: deps.getSequenceLabel(validation.rule),
              tanda: deps.getTandaSequenceLabel(tanda),
            }),
            deps.t("allowOverride"),
            () => {
              placeTandaInPlaylistSlot(tandaId, index, {
                allowStyleMismatch: true,
              });
            },
          );
          return false;
        } else if (!options?.allowStyleMismatch && !options?.allowCountMismatch) {
          deps.setStatus(
            deps.t("statusPlaylistSequenceMismatch", {
              rule: deps.getSequenceLabel(validation.rule),
              tanda: deps.getTandaSequenceLabel(tanda),
            }),
          );
          return false;
        }
        if (validation.reason === "count") {
          options = { ...options, allowCountMismatch: true };
        }
      }
      const mismatch =
        validation.reason === "style" && options?.allowStyleMismatch
          ? "style"
          : undefined;
      deps.setSlot(index, { kind: "tanda", tandaId, mismatch });
      deps.normalizePlaylist();
      if (!options?.deferUi) {
        deps.showPlaylistPanel();
        deps.markPlaylistPulse(index);
        deps.renderPlaylist();
      }
      return true;
    }
    return false;
  };

  return { addTandaToPlaylist, placeTandaInPlaylistSlot };
};
