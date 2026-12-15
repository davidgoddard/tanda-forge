import { setRemoveButtonIcon } from "../modules/remove-button.js";
import type { OutputChannel } from "../playback-types.js";
import { summarizeTrackArtist,summarizeTandaTracks } from "../../shared/tanda-utils.js";
import { getTandaCompletionAnchors } from "../../shared/tanda-completion.js";
import type { PlaylistItem,TandaDraft } from "../domain.js";
import { selectTandaVariantStyle,toggleTandaBaseStyle } from "../../shared/tanda-style-selection.js";
import { formatStylePillLabel,splitStyleLabel,type StyleFamily } from "../../shared/style-families.js";
import { isTandaEmpty } from "../modules/tanda-draft-ownership.js";
import { buildTandaTrackLabel } from "../modules/tanda-track-view.js";
import { createTrackEnergyBar } from "../modules/playlist-energy-bar.js";
import { type RightPanelTab } from "../state/renderer-ui-store.js";

type TrackRow = import("../../shared/types.js").TrackRow;

type TrackTandaUsage = import("../../shared/types.js").TrackTandaUsage;

type PlayOptions = {
  allowToggle?: boolean;
  startAtSeconds?: number;
  maxDurationSeconds?: number;
  isCortinaPlayback?: boolean;
  autoStopFadeMs?: number;
  fromPlaylist?: boolean;
  transitionFadeMs?: number;
};

interface TandaDesignerViewDependencies {
  readonly tandaListEl: HTMLDivElement | null;
  readonly playlistTandaEditorEl: HTMLDivElement | null;
  readonly tandaDrafts: TandaDraft[];
  selectedTandaId: string | null;
  readonly createEmptyTanda: () => TandaDraft;
  readonly ensureTandaDraft: (tanda: TandaDraft, origin?: TandaDraft["origin"]) => void;
  readonly activeRightTab: RightPanelTab;
  readonly generateTandaBtn: HTMLButtonElement | null;
  readonly getDesignerGenerationTarget: () => { targetStyles: string[]; targetCount: number; };
  readonly t: (key: string, params?: Record<string, string | number>) => string;
  readonly isTandaLocked: (tandaId: string) => boolean;
  readonly tandaEditorHostTab: RightPanelTab;
  readonly playlistOpenTandaIndex: number | null;
  readonly isPlaylistTandaSlotLocked: (playlistIndex: number, slotIndex: number) => boolean;
  selectedStyles: string[];
  readonly toBaseStyleFilters: (styles: string[]) => string[];
  readonly setActiveTanda: (tandaId: string | null) => void;
  readonly getBaseStyles: () => string[];
  readonly styleFamilies: StyleFamily[];
  readonly openTandaStyleVariantMenu: (x: number, y: number, baseStyle: string, family: StyleFamily, onSelectVariant: (styleValue: string) => void) => void;
  readonly STYLE_VARIANT_LONG_PRESS_MS: number;
  readonly trackCache: Map<string, TrackRow>;
  readonly isEnergyEnabled: () => boolean;
  readonly getEffectiveTrackDurationMs: (track: TrackRow | null) => number;
  readonly getInstrumentalLabel: (status: string) => string;
  readonly formatTime: (seconds: number) => string;
  readonly getPlaylistEditorFillTarget: (tanda: TandaDraft, index: number) => { targetCount: number; targetStyles: string[]; };
  readonly queueTrackTandaUsage: (trackId: string) => void;
  readonly resolveNowPlayingTrackLabel: (track?: TrackRow) => string;
  readonly headphoneAvailable: boolean;
  readonly buildHeadphoneButton: (trackId?: string | null) => HTMLButtonElement;
  readonly playOnChannel: (channel: OutputChannel, filePath: string, trackId: string, track: TrackRow | null, gainDb: number | null | undefined, options?: PlayOptions | undefined) => Promise<boolean>;
  readonly updateHeadphoneButtonIndicators: () => void;
  readonly buildActionButton: (labelKey: string, shortKey: string, action: string) => HTMLButtonElement;
  readonly isTrackUsedInOtherTanda: (usage: TrackTandaUsage | undefined, editedTanda: TandaDraft) => boolean;
  readonly trackTandaUsageCache: Map<string, TrackTandaUsage>;
  readonly buildDetailMenuButton: () => HTMLButtonElement;
  readonly liveTandaEdit: { original: TandaDraft; startedThrough: number; } | null;
  readonly playlistItems: (PlaylistItem | null)[];
  readonly clearPlaylistOpenTanda: () => void;
  readonly getOpenPlaylistTandaIndex: () => number | null;
  readonly resolveTandaDraft: (tandaId: string) => TandaDraft | null;
}

export const createTandaDesignerView = (deps: TandaDesignerViewDependencies) => {
  const renderTandaDesigner = () => {
    if (!deps.tandaListEl && !deps.playlistTandaEditorEl) {
      return;
    }
    const designerDrafts = deps.tandaDrafts.filter((item) => item.origin !== "playlist");
    const selectedDesigner = deps.selectedTandaId
      ? designerDrafts.find((item) => item.id === deps.selectedTandaId) ?? null
      : null;
    const nonEmptyDesignerDrafts = designerDrafts.filter((item) => !isTandaEmpty(item));
    const emptyDesignerDrafts = designerDrafts.filter((item) => isTandaEmpty(item));
    let orderedDesignerDrafts: TandaDraft[] = [];
    let designerSelectedId: string | null = selectedDesigner?.id ?? null;

    if (nonEmptyDesignerDrafts.length === 0) {
      let chosenEmpty =
        (selectedDesigner && isTandaEmpty(selectedDesigner)
          ? selectedDesigner
          : emptyDesignerDrafts[0]) ?? null;
      if (!chosenEmpty) {
        chosenEmpty = deps.createEmptyTanda();
        deps.ensureTandaDraft(chosenEmpty, "designer");
        designerDrafts.push(chosenEmpty);
      }
      const remainingNonEmpty = designerDrafts.filter(
        (item) => !isTandaEmpty(item) && item.id !== chosenEmpty?.id,
      );
      orderedDesignerDrafts = chosenEmpty
        ? [chosenEmpty, ...remainingNonEmpty]
        : remainingNonEmpty;
      if (!designerSelectedId) {
        designerSelectedId = chosenEmpty?.id ?? null;
      }
    } else {
      // Do not auto-insert a default empty draft when real tandas already exist.
      // User can explicitly create another empty draft via Add Tanda.
      orderedDesignerDrafts = [...nonEmptyDesignerDrafts, ...emptyDesignerDrafts];
      if (
        !designerSelectedId ||
        !orderedDesignerDrafts.some((item) => item.id === designerSelectedId)
      ) {
        designerSelectedId = nonEmptyDesignerDrafts[0]?.id ?? null;
      }
    }
    if (
      deps.activeRightTab === "tanda-designer-tab" &&
      designerSelectedId &&
      deps.selectedTandaId !== designerSelectedId
    ) {
      deps.selectedTandaId = designerSelectedId;
    }
    if (deps.generateTandaBtn) {
      const selected = designerSelectedId
        ? orderedDesignerDrafts.find((item) => item.id === designerSelectedId) ?? null
        : null;
      const { targetCount } = deps.getDesignerGenerationTarget();
      const complete = selected
        && getTandaCompletionAnchors({ ...selected, preferredSize: targetCount }).length > 0;
      deps.generateTandaBtn.classList.remove("hidden");
      deps.generateTandaBtn.textContent = deps.t(complete ? "completeTanda" : "generateTanda");
    }
    const renderInto = (
      container: HTMLDivElement,
      drafts: TandaDraft[],
      selectedId: string | null,
    ) => {
      container.innerHTML = "";
      drafts.forEach((tanda) => {
        const locked = deps.isTandaLocked(tanda.id);
        const hostedPlaylistIndex =
          deps.tandaEditorHostTab === "playlist-tab" ? deps.playlistOpenTandaIndex : null;
        const isSlotLocked = (slotIndex: number) =>
          locked ||
          (hostedPlaylistIndex !== null &&
            deps.isPlaylistTandaSlotLocked(hostedPlaylistIndex, slotIndex));
        const card = document.createElement("div");
        card.className = `tanda-card${tanda.id === selectedId ? " selected" : ""}`;
        if (locked) {
          card.classList.add("locked");
        }
        card.dataset.tandaId = tanda.id;

        const header = document.createElement("div");
        header.className = "tanda-header";

        const nameRow = document.createElement("div");
        nameRow.className = "tanda-row";
        const nameInput = document.createElement("input");
        nameInput.className = "tanda-name";
        nameInput.value = tanda.name;
        nameInput.placeholder = deps.t("tandaNameLabel");
        nameInput.disabled = locked;
        nameInput.addEventListener("input", () => {
          tanda.name = nameInput.value;
        });
        const ratingLabel = document.createElement("span");
        ratingLabel.className = "tanda-meta";
        ratingLabel.textContent = deps.t("tandaRatingLabel");
        const ratingSelect = document.createElement("select");
        ratingSelect.className = "tanda-rating";
        ratingSelect.setAttribute("aria-label", deps.t("tandaRatingLabel"));
        ratingSelect.disabled = locked;
        for (let rating = 0; rating <= 5; rating += 1) {
          const option = document.createElement("option");
          option.value = rating.toString();
          option.textContent = rating.toString();
          ratingSelect.appendChild(option);
        }
        ratingSelect.value = tanda.rating.toString();
        ratingSelect.addEventListener("change", () => {
          tanda.rating = Number.parseInt(ratingSelect.value, 10);
        });
        nameRow.append(nameInput, ratingLabel, ratingSelect);

        const styleRow = document.createElement("div");
        styleRow.className = "tanda-row";
        const styleLabel = document.createElement("span");
        styleLabel.textContent = deps.t("tandaStylesLabel");
        styleLabel.className = "tanda-meta";
        const styleOptions = document.createElement("div");
        styleOptions.className = "tanda-style-options";
        const anyButton = document.createElement("button");
        anyButton.textContent = deps.t("tandaAnyStyle");
        anyButton.classList.toggle("active", tanda.styles.length === 0);
        anyButton.disabled = locked;
        anyButton.addEventListener("click", () => {
          tanda.styles = [];
          deps.selectedStyles = deps.toBaseStyleFilters(tanda.styles);
          deps.setActiveTanda(tanda.id);
        });
        styleOptions.appendChild(anyButton);
        deps.getBaseStyles().forEach((baseStyle) => {
          const button = document.createElement("button");
          const selectedVariantStyle = tanda.styles.reduce<string | null>((found, selectedStyle) => {
            if (found) {
              return found;
            }
            const parts = splitStyleLabel(selectedStyle);
            return parts.base === baseStyle && parts.variant ? selectedStyle : null;
          }, null);
          button.textContent = selectedVariantStyle
            ? formatStylePillLabel(selectedVariantStyle, deps.styleFamilies)
            : baseStyle;
          button.title = selectedVariantStyle ?? baseStyle;
          button.classList.toggle(
            "active",
            tanda.styles.some((selected) => splitStyleLabel(selected).base === baseStyle),
          );
          button.disabled = locked;
          let longPressTimer: number | null = null;
          const clearLongPress = () => {
            if (longPressTimer !== null) {
              window.clearTimeout(longPressTimer);
              longPressTimer = null;
            }
          };
          button.addEventListener("click", () => {
            if (button.dataset.longPressHandled === "1") {
              button.dataset.longPressHandled = "0";
              return;
            }
            tanda.styles = toggleTandaBaseStyle(tanda.styles, baseStyle);
            deps.selectedStyles = deps.toBaseStyleFilters(tanda.styles);
            deps.setActiveTanda(tanda.id);
          });
          button.addEventListener("contextmenu", (event) => {
            event.preventDefault();
            const family = deps.styleFamilies.find((item) => item.base === baseStyle);
            if (!family || family.variants.length === 0) {
              return;
            }
            clearLongPress();
            deps.openTandaStyleVariantMenu(
              event.clientX,
              event.clientY,
              baseStyle,
              family,
              (styleValue) => {
                tanda.styles = selectTandaVariantStyle(tanda.styles, baseStyle, styleValue);
                deps.selectedStyles = deps.toBaseStyleFilters(tanda.styles);
                deps.setActiveTanda(tanda.id);
              },
            );
          });
          button.addEventListener("mousedown", (event) => {
            if (event.button !== 0) {
              return;
            }
            const family = deps.styleFamilies.find((item) => item.base === baseStyle);
            if (!family || family.variants.length === 0) {
              return;
            }
            clearLongPress();
            longPressTimer = window.setTimeout(() => {
              longPressTimer = null;
              const rect = button.getBoundingClientRect();
              button.dataset.longPressHandled = "1";
              deps.openTandaStyleVariantMenu(
                rect.left + Math.min(rect.width - 8, 24),
                rect.bottom + 4,
                baseStyle,
                family,
                (styleValue) => {
                  tanda.styles = selectTandaVariantStyle(tanda.styles, baseStyle, styleValue);
                  deps.selectedStyles = deps.toBaseStyleFilters(tanda.styles);
                  deps.setActiveTanda(tanda.id);
                },
              );
            }, deps.STYLE_VARIANT_LONG_PRESS_MS);
          });
          button.addEventListener("mouseup", clearLongPress);
          button.addEventListener("mouseleave", clearLongPress);
          button.addEventListener("touchstart", () => {
            const family = deps.styleFamilies.find((item) => item.base === baseStyle);
            if (!family || family.variants.length === 0) {
              return;
            }
            clearLongPress();
            longPressTimer = window.setTimeout(() => {
              longPressTimer = null;
              const rect = button.getBoundingClientRect();
              button.dataset.longPressHandled = "1";
              deps.openTandaStyleVariantMenu(
                rect.left + Math.min(rect.width - 8, 24),
                rect.bottom + 4,
                baseStyle,
                family,
                (styleValue) => {
                  tanda.styles = selectTandaVariantStyle(tanda.styles, baseStyle, styleValue);
                  deps.selectedStyles = deps.toBaseStyleFilters(tanda.styles);
                  deps.setActiveTanda(tanda.id);
                },
              );
            }, deps.STYLE_VARIANT_LONG_PRESS_MS);
          });
          button.addEventListener("touchend", clearLongPress);
          button.addEventListener("touchcancel", clearLongPress);
          styleOptions.appendChild(button);
        });
        styleRow.append(styleLabel, styleOptions);

        const metaRow = document.createElement("div");
        metaRow.className = "tanda-row";
        const tracks = tanda.trackSlots.map((trackId) =>
          trackId ? deps.trackCache.get(trackId) ?? null : null,
        );
        const totalDurationMs = tracks.reduce(
          (sum, track) => sum + deps.getEffectiveTrackDurationMs(track),
          0,
        );
      const summary = summarizeTandaTracks(
        tracks.map((track) => {
          if (!track) {
            return null;
          }
          return {
            artist: summarizeTrackArtist(track),
            year: track.year,
            instrumental: track.instrumental ?? null,
          };
        }),
      );
      const countMeta = document.createElement("span");
      countMeta.className = "tanda-meta";
      countMeta.textContent = `${deps.t("tandaTrackCountLabel")}: ${tanda.trackSlots.filter(
        Boolean,
      ).length}`;
      const instrumentalMeta = document.createElement("span");
      instrumentalMeta.className = "tanda-meta";
      instrumentalMeta.textContent = deps.getInstrumentalLabel(
        summary.instrumentalStatus,
      );
      const durationMeta = document.createElement("span");
      durationMeta.className = "tanda-meta";
      durationMeta.textContent = `${deps.t("tandaDurationLabel")}: ${deps.formatTime(
        totalDurationMs / 1000,
      )}`;
      metaRow.append(countMeta, instrumentalMeta, durationMeta);

      if (container === deps.playlistTandaEditorEl && deps.playlistOpenTandaIndex !== null && !locked) {
        const { targetCount } = deps.getPlaylistEditorFillTarget(tanda, deps.playlistOpenTandaIndex);
        const trackCount = tanda.trackSlots.filter(Boolean).length;
        if (trackCount < targetCount) {
          const fillButton = document.createElement("button");
          fillButton.className = "tanda-playlist-fill";
          fillButton.dataset.action = "tanda-fill-playlist";
          fillButton.textContent = deps.t(trackCount ? "completeTanda" : "generateTanda");
          header.appendChild(fillButton);
        }
      }
      header.append(nameRow, styleRow, metaRow);

      const trackList = document.createElement("div");
      trackList.className = "tanda-track-list";
      tanda.trackSlots.forEach((trackId, index) => {
        const trackLocked = isSlotLocked(index);
        const row = document.createElement("div");
        row.className = `tanda-track-row${trackId ? "" : " placeholder"}`;
        row.dataset.tandaId = tanda.id;
        row.dataset.slotIndex = index.toString();
        if (trackId) {
          row.dataset.trackId = trackId;
          deps.queueTrackTandaUsage(trackId);
        }
        const label = document.createElement("span");
        if (trackId) {
          const track = deps.trackCache.get(trackId);
          label.textContent = track
            ? buildTandaTrackLabel(deps.resolveNowPlayingTrackLabel(track), track.bpm)
            : deps.t("tandaPlaceholder");
        } else {
          label.textContent = deps.t("tandaPlaceholder");
        }
        const actions = document.createElement("div");
        actions.className = "tanda-track-actions";
        if (trackId) {
          const track = deps.trackCache.get(trackId);
          if (deps.headphoneAvailable && track) {
            const headphoneButton = deps.buildHeadphoneButton(track.id);
            headphoneButton.addEventListener("click", async (event) => {
              event.preventDefault();
              event.stopPropagation();
              await deps.playOnChannel(
                "headphone",
                track.full_path,
                track.id,
                track,
                track.gain_db ?? null,
              );
              deps.updateHeadphoneButtonIndicators();
            });
            actions.appendChild(headphoneButton);
          }
          const menu = document.createElement("div");
          menu.className = "tanda-track-menu";
          const editButton = deps.buildActionButton(
            "actionEditTrack",
            "actionEditTrackShort",
            "tanda-edit-track",
          );
          editButton.disabled = trackLocked;
          menu.appendChild(editButton);
          const searchButton = deps.buildActionButton(
            "actionSearch",
            "actionSearchShort",
            "tanda-search-track",
          );
          searchButton.disabled = trackLocked;
          menu.appendChild(searchButton);
          if (deps.isTrackUsedInOtherTanda(deps.trackTandaUsageCache.get(trackId), tanda)) {
            const findTandasButton = deps.buildActionButton(
              "actionFindTandas",
              "actionFindTandasShort",
              "tanda-find-track-tandas",
            );
            findTandasButton.disabled = trackLocked;
            menu.appendChild(findTandasButton);
          }
          const clipboardButton = deps.buildActionButton(
            "tandaRemoveTrack",
            "actionSendClipboardShort",
            "tanda-remove",
          );
          clipboardButton.disabled = trackLocked;
          menu.appendChild(clipboardButton);
          const discardButton = deps.buildActionButton(
            "tandaDiscardTrack",
            "tandaDiscardTrackShort",
            "tanda-discard-track",
          );
          discardButton.disabled = trackLocked;
          menu.appendChild(discardButton);
          const menuButton = deps.buildDetailMenuButton();
          menuButton.dataset.action = "tanda-track-menu";
          actions.append(menu, menuButton);
        }
        const upButton = deps.buildActionButton(
          "tandaMoveUp",
          "tandaMoveUpShort",
          "tanda-up",
        );
        upButton.disabled = trackLocked || (index > 0 && isSlotLocked(index - 1));
        const downButton = deps.buildActionButton(
          "tandaMoveDown",
          "tandaMoveDownShort",
          "tanda-down",
        );
        downButton.disabled = trackLocked ||
          (index + 1 < tanda.trackSlots.length && isSlotLocked(index + 1));
        actions.append(upButton, downButton);
        row.append(label, document.createElement("span"), actions);
        const track = trackId ? deps.trackCache.get(trackId) : null;
        if (track && deps.isEnergyEnabled()) {
          row.append(createTrackEnergyBar(track, deps.t));
        }
        trackList.appendChild(row);
      });

      const footerRow = document.createElement("div");
      footerRow.className = "tanda-row";
      const addSlotButton = document.createElement("button");
      addSlotButton.textContent = deps.t("tandaAddSlot");
      addSlotButton.dataset.action = "tanda-add-slot";
      addSlotButton.dataset.tandaId = tanda.id;
      addSlotButton.disabled = locked;
      const saveButton = document.createElement("button");
      saveButton.textContent = deps.t("tandaSave");
      saveButton.dataset.action = "tanda-save";
      saveButton.dataset.tandaId = tanda.id;
      saveButton.disabled = locked && deps.liveTandaEdit?.original.id !== tanda.id;
      const doneButton = document.createElement("button");
      doneButton.textContent = deps.t("tandaDone");
      doneButton.dataset.action = "tanda-done";
      doneButton.dataset.tandaId = tanda.id;
      doneButton.disabled = false;
      const deleteButton = document.createElement("button");
      setRemoveButtonIcon(deleteButton, deps.t("tandaDelete"));
      deleteButton.dataset.action = "tanda-delete";
      deleteButton.dataset.tandaId = tanda.id;
      deleteButton.disabled = locked || deps.liveTandaEdit?.original.id === tanda.id;
      const clipButton = document.createElement("button");
      clipButton.textContent = deps.t("tandaToClipboard");
      clipButton.dataset.action = "tanda-clip";
      clipButton.dataset.tandaId = tanda.id;
      clipButton.disabled = locked;
      const playlistButton = document.createElement("button");
      playlistButton.textContent = deps.t("tandaToPlaylist");
      playlistButton.dataset.action = "tanda-playlist";
      playlistButton.dataset.tandaId = tanda.id;
      playlistButton.disabled = locked;
      footerRow.append(
        addSlotButton,
        saveButton,
        doneButton,
        deleteButton,
        clipButton,
        playlistButton,
      );

      card.append(header, trackList, footerRow);
      card.addEventListener("click", (event) => {
        const target = event.target as HTMLElement;
        if (target.closest("button") || target.tagName === "INPUT" || target.tagName === "SELECT") {
          return;
        }
        deps.setActiveTanda(tanda.id);
      });
        container.appendChild(card);
      });
    };
    if (deps.tandaListEl) {
      renderInto(deps.tandaListEl, orderedDesignerDrafts, designerSelectedId);
      const designerVisible =
        deps.activeRightTab === "tanda-designer-tab" && deps.tandaEditorHostTab !== "playlist-tab";
      deps.tandaListEl.dataset.state = designerVisible ? "visible" : "hidden";
    }
    if (deps.playlistTandaEditorEl) {
      const resolvePlaylistEditorIndex = () => {
        if (deps.playlistOpenTandaIndex === null) {
          return null;
        }
        if (
          deps.playlistOpenTandaIndex < 0 ||
          deps.playlistOpenTandaIndex >= deps.playlistItems.length
        ) {
          deps.clearPlaylistOpenTanda();
          return null;
        }
        const item = deps.playlistItems[deps.playlistOpenTandaIndex];
        if (!item || item.kind !== "tanda") {
          deps.clearPlaylistOpenTanda();
          return null;
        }
        return deps.playlistOpenTandaIndex;
      };
      const openIndex =
        deps.tandaEditorHostTab === "playlist-tab"
          ? resolvePlaylistEditorIndex()
          : deps.getOpenPlaylistTandaIndex();
      let playlistDrafts: TandaDraft[] = [];
      if (
        openIndex !== null &&
        deps.tandaEditorHostTab === "playlist-tab" &&
        deps.activeRightTab === "playlist-tab"
      ) {
        const openItem = deps.playlistItems[openIndex];
        if (openItem?.kind === "tanda") {
          const openDraft = deps.resolveTandaDraft(openItem.tandaId);
          if (openDraft) {
            playlistDrafts = [openDraft];
          }
        }
      }
      const playlistSelectedId = playlistDrafts[0]?.id ?? null;
      renderInto(deps.playlistTandaEditorEl, playlistDrafts, playlistSelectedId);
      const shouldShow =
        deps.tandaEditorHostTab === "playlist-tab" &&
        deps.activeRightTab === "playlist-tab" &&
        openIndex !== null &&
        playlistDrafts.length > 0;
      deps.playlistTandaEditorEl.classList.toggle("hidden", !shouldShow);
      deps.playlistTandaEditorEl.dataset.state = shouldShow ? "visible" : "hidden";
    }
  };

  return { renderTandaDesigner };
};
