import { normalizeStyleName,collectStylesFromTracks } from "../../shared/tanda-utils.js";
import type { PlaylistItem,TandaDraft } from "../domain.js";
import { type SequenceEntry } from "../../shared/playlist-sequence.js";
import { type RightPanelTab } from "../state/renderer-ui-store.js";

type TrackRow = import("../../shared/types").TrackRow;

interface PlaylistTrackEditsDependencies {
  readonly normalizePlaylist: () => void;
  readonly getPlaylistTargetIndex: () => number | null;
  readonly getPlaylistTrackTargetIndex: () => number | null;
  readonly getOpenPlaylistTandaIndex: () => number | null;
  readonly findFirstEmptyPlaylistSlot: () => number;
  readonly setStatus: (message: string) => void;
  readonly t: (key: string, params?: Record<string, string | number>) => string;
  readonly isPlaylistIndexLocked: (index: number) => boolean;
  readonly getItems: () => readonly (PlaylistItem | null)[];
  readonly setSlot: (index: number, item: PlaylistItem | null) => void;
  readonly clearPlaylistTarget: () => void;
  readonly renderPlaylist: () => void;
  readonly cacheTrack: (track: TrackRow) => void;
  readonly getCachedTrack: (id: string) => TrackRow | null;
  readonly markPlaylistPulse: (index: number) => void;
  readonly retainPlaylistTrackTargetAtIndex: (index: number) => number | null;
  readonly scrollPlaylistToIndex: (index: number) => void;
  readonly resolveTandaDraft: (tandaId: string) => TandaDraft | null;
  readonly availableStyles: string[];
  readonly validateTandaForSlot: (tanda: TandaDraft, slotIndex: number) => { ok: boolean; rule: null; reason?: undefined; trackCount?: undefined; } | { ok: boolean; rule: SequenceEntry; reason: "style" | "count" | undefined; trackCount: number; };
  readonly showAlertAction: (message: string, actionLabel: string, onAction: () => void) => void;
  readonly getSequenceLabel: (rule: SequenceEntry) => string;
  readonly getTandaSequenceLabel: (tanda: TandaDraft) => string;
  readonly ensurePlaylistEditableTanda: (tandaId: string, index: number) => TandaDraft | null;
  readonly showPlaylistPanel: () => void;
  readonly setOpenTandaIndex: (index: number) => void;
  readonly clearPlaylistOpenTanda: () => void;
  readonly retainAndCenterTarget: (index: number) => void;
  readonly createPlaylistTandaForSlot: (slotIndex: number, track?: TrackRow) => TandaDraft;
  readonly ensureTandaDraft: (tanda: TandaDraft, origin?: TandaDraft["origin"]) => void;
  readonly getRuleForSlot: (slotIndex: number) => SequenceEntry | null;
  readonly getStyleMismatchForTrack: (slotIndex: number, track: TrackRow) => boolean;
  readonly openTandaInDesigner: (tandaId: string, source?: TandaDraft | null, returnTab?: RightPanelTab | null) => void;
  readonly activateRightTab: (tabId: RightPanelTab) => void;
}

export const createPlaylistTrackEdits = (deps: PlaylistTrackEditsDependencies) => {
  const appendTrackToPlaylist = (
    track: TrackRow,
    options?: { allowStyleMismatch?: boolean; forcedIndex?: number; expectedTandaId?: string },
  ) => {
    deps.normalizePlaylist();
    const targetIndex = deps.getPlaylistTargetIndex();
    const trackTargetIndex = deps.getPlaylistTrackTargetIndex();
    const openIndex = deps.getOpenPlaylistTandaIndex();
    const insertIndex =
      options?.forcedIndex ??
      trackTargetIndex ??
      targetIndex ??
      openIndex ??
      deps.findFirstEmptyPlaylistSlot();
    if (insertIndex < 0) {
      deps.setStatus(deps.t("statusPlaylistNoEmptySlot"));
      return;
    }
    if (deps.isPlaylistIndexLocked(insertIndex)) {
      deps.setStatus(deps.t("statusPlaylistLocked"));
      return;
    }
    if (
      options?.forcedIndex === undefined &&
      trackTargetIndex !== null &&
      insertIndex === trackTargetIndex
    ) {
      const existingTrack = deps.getItems()[insertIndex];
      if (existingTrack && existingTrack.kind !== "track") {
        deps.clearPlaylistTarget();
        deps.renderPlaylist();
        return;
      }
      deps.setSlot(insertIndex, { kind: "track", track });
      deps.cacheTrack(track);
      deps.markPlaylistPulse(insertIndex);
      deps.retainPlaylistTrackTargetAtIndex(insertIndex);
      deps.renderPlaylist();
      requestAnimationFrame(() => deps.scrollPlaylistToIndex(insertIndex));
      return;
    }
    const existing = deps.getItems()[insertIndex];
    if (options?.expectedTandaId &&
        (existing?.kind !== "tanda" || existing.tandaId !== options.expectedTandaId)) {
      return;
    }
    if (existing?.kind === "tanda") {
      const sourceTanda = deps.resolveTandaDraft(existing.tandaId);
      if (!sourceTanda) {
        return;
      }
      const replacingSingleTrack = insertIndex === targetIndex && sourceTanda.trackSlots.length === 1;
      const trackIndex = replacingSingleTrack ? 0 : sourceTanda.trackSlots.findIndex((slot) => !slot);
      if (trackIndex < 0) {
        deps.setStatus(deps.t("statusPlaylistNoEmptySlot"));
        return;
      }
      const previewTrackSlots = [...sourceTanda.trackSlots];
      previewTrackSlots[trackIndex] = track.id;
      const previewTracks = previewTrackSlots.map((id) =>
        id === track.id ? track : id ? deps.getCachedTrack(id) : null,
      );
      const derivedStyles = collectStylesFromTracks(previewTracks, deps.availableStyles);
      const normalizedExisting = sourceTanda.styles
        .map((style) => normalizeStyleName(style))
        .map((normalized) =>
          deps.availableStyles.find(
            (style) => normalizeStyleName(style) === normalized,
          ),
        )
        .filter(Boolean) as string[];
      const previewStyles = replacingSingleTrack
        ? [normalizeStyleName(track.genre ?? "")].filter(Boolean)
        : Array.from(new Set([...normalizedExisting, ...derivedStyles]));
      const previewTanda: TandaDraft = {
        ...sourceTanda,
        styles: previewStyles,
        trackSlots: previewTrackSlots,
      };
      const validation = deps.validateTandaForSlot(previewTanda, insertIndex);
      if (
        validation.reason === "style" &&
        validation.rule &&
        !options?.allowStyleMismatch
      ) {
        deps.showAlertAction(
          deps.t("confirmPlaylistSequenceStyleOverride", {
            rule: deps.getSequenceLabel(validation.rule),
            tanda: deps.getTandaSequenceLabel(previewTanda),
          }),
          deps.t("allowOverride"),
          () => {
            appendTrackToPlaylist(track, {
              allowStyleMismatch: true,
              forcedIndex: insertIndex,
              expectedTandaId: existing.tandaId,
            });
          },
        );
        return;
      }
      const tanda = deps.ensurePlaylistEditableTanda(existing.tandaId, insertIndex);
      if (!tanda) {
        return;
      }
      tanda.trackSlots = previewTrackSlots;
      tanda.styles = previewStyles;
      deps.cacheTrack(track);
      const mismatch =
        validation.reason === "style" || validation.reason === "count"
          ? validation.reason
          : undefined;
      deps.setSlot(insertIndex, {
        kind: "tanda",
        tandaId: tanda.id,
        mismatch,
      });
      deps.normalizePlaylist();
      deps.showPlaylistPanel();
      deps.markPlaylistPulse(insertIndex);
      deps.setOpenTandaIndex(insertIndex);
      if (!tanda.trackSlots.some((slot) => !slot)) {
        deps.clearPlaylistOpenTanda();
      }
      if (targetIndex !== null) {
        deps.retainAndCenterTarget(targetIndex);
      }
      deps.renderPlaylist();
      requestAnimationFrame(() => deps.scrollPlaylistToIndex(insertIndex));
      return;
    }
    const tanda = deps.createPlaylistTandaForSlot(insertIndex, track);
    deps.ensureTandaDraft(tanda);
    const rule = deps.getRuleForSlot(insertIndex);
    const mismatch = deps.getStyleMismatchForTrack(insertIndex, track) ? "style" : undefined;
    if (mismatch && rule && !options?.allowStyleMismatch) {
      deps.showAlertAction(
        deps.t("confirmPlaylistSequenceStyleOverride", {
          rule: deps.getSequenceLabel(rule),
          tanda: deps.getTandaSequenceLabel(tanda),
        }),
        deps.t("allowOverride"),
        () => {
          appendTrackToPlaylist(track, {
            allowStyleMismatch: true,
            forcedIndex: insertIndex,
          });
        },
      );
      return;
    }
    if (mismatch) {
      if (rule) {
        deps.setStatus(
          deps.t("statusPlaylistSequenceMismatch", {
            rule: deps.getSequenceLabel(rule),
          }),
        );
      }
    }
    deps.setSlot(insertIndex, { kind: "tanda", tandaId: tanda.id, mismatch });
    deps.normalizePlaylist();
    deps.cacheTrack(track);
    deps.showPlaylistPanel();
    deps.setOpenTandaIndex(insertIndex);
    deps.openTandaInDesigner(tanda.id, tanda, "playlist-tab");
    if (tanda.trackSlots.every(Boolean)) {
      deps.clearPlaylistOpenTanda();
    }
    deps.markPlaylistPulse(insertIndex);
    if (targetIndex !== null) {
      deps.retainAndCenterTarget(targetIndex);
    }
    deps.renderPlaylist();
    requestAnimationFrame(() => deps.scrollPlaylistToIndex(insertIndex));
  };

  const sendTrackToPlaylistTanda = (track: TrackRow) => {
    deps.normalizePlaylist();
    if (deps.getPlaylistTargetIndex() !== null || deps.getPlaylistTrackTargetIndex() !== null) {
      appendTrackToPlaylist(track);
    } else {
      const openIndex = deps.getOpenPlaylistTandaIndex();
      const insertIndex = openIndex ?? Math.max(0, deps.getItems().length - 1);
      appendTrackToPlaylist(track, { forcedIndex: insertIndex });
    }
    deps.activateRightTab("playlist-tab");
  };

  return { appendTrackToPlaylist, sendTrackToPlaylistTanda };
};
