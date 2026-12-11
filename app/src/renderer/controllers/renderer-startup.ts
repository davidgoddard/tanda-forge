import { composeStartupLibrary } from "./startup-library.js";
import { initializeRemoteDisplayPairing } from "./remote-display-pairing-controller.js";
import { composeStartupSettings } from "./settings/startup-settings.js";
import { composeStartupInteractions } from "./startup-interactions.js";
import { composeStartupShell } from "./startup-shell.js";
import { loadStartupWorkspace,restoreStartupViews } from "./startup-hydration.js";
import { renderRootRelocationProgress } from "./library-setup-controller.js";
import { CLIPBOARD_AVAILABLE_ID,CLIPBOARD_LEAST_ID,CLIPBOARD_NEW_ID,CLIPBOARD_STYLE_REVIEW_ID,CLIPBOARD_TOP_ID,CLIPBOARD_UNSTYLED_ID } from "../controllers/clipboard-collections-controller.js";
import { attachModalDrag } from "../modules/modal-drag.js";
import { type RatingFilter } from "../../shared/rating-filter.js";
import { formatSequenceInput,getSequenceAlternativeStyles,parseSequence,validateSequenceCodes,validateSequenceSyntax } from "../../shared/playlist-sequence.js";
import { initializePlaylistPatterns } from "./settings/playlist-patterns-controller.js";
import { applyClipboardClear,resolveClipboardSelectionAfterClear } from "../../shared/clipboard-clear.js";
import { shouldIgnoreNowPlayingSectionClick } from "../modules/now-playing-interactions.js";
import { initializePlaylistPanelActions } from "./playlist-interactions-controller.js";
import { activateSettingsTab,pulseSettingsSection,resolveOutputModeValue,scrollSettingsContentTo } from "../modules/settings-view.js";
import { type LibraryWorkflowStepKey } from "../modules/library-workflow.js";
import { type OutputMode } from "../state/renderer-ui-store.js";
import type { RendererStartupDependencies } from "./startup-dependencies.js";

export const createRendererStartup = (deps: RendererStartupDependencies) => {
  const clipboardFilterInput = deps.elements.clipboardFilterInput;
  const searchDiversityBtn = deps.elements.searchDiversityBtn;
  const nowPlayingDynamicsMixInput = deps.elements.nowPlayingDynamicsMixInput;
  const displayLagToggle = deps.elements.displayLagToggle;
  const displayLagModalInput = deps.elements.displayLagModalInput;
  const playlistSequenceInput = deps.elements.playlistSequenceInput;
  const init = async () => {
    if (!window.tanda) {
      deps.setStatus(deps.t("statusNoApi"));
      return;
    }
    deps.initAudioSimilarityInteractions();
    deps.initDuplicateFocusInteractions();

    try {
      const version = await window.tanda.getAppVersion();
      if (version.trim()) {
        deps.appVersion = version.trim();
      }
    } catch {
      deps.appVersion = "—";
    }

    const settingsLibraryController = await composeStartupLibrary(deps, window.tanda);
    const { settingsPlaylistController, settingsSearchAudioController, settingsGeneralController, settingsCatalogController } = composeStartupSettings(deps);
    const { libraryListInteractionsController, panelInteractionsController, playlistInteractionsController } = composeStartupInteractions(deps);
    const { appRuntimeController, settingsShellController } = composeStartupShell(deps);
    deps.elements.openLibrarySetupMain?.addEventListener("click", async () => {
      await deps.setSettingsOpen(true);
      activateSettingsTab(deps.tabButtons, deps.tabPanels, "library");
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          scrollSettingsContentTo(deps.elements.settingsContent, deps.elements.libraryRootsSection);
          pulseSettingsSection(deps.elements.libraryRootsSection);
        });
      });
    });
    const savedMode = (localStorage.getItem("tanda-mode") ?? "prep") as OutputMode;
    deps.setAppModeState(resolveOutputModeValue(savedMode));
    document.body.classList.toggle("mode-live", deps.appMode === "live");

    window.addEventListener("error", (event) => {
      const message =
        event.error?.message ?? event.message ?? deps.t("statusUnknownError");
      deps.showAlert(
        deps.t("statusRendererErrorDetail", {
          message: deps.formatAlertErrorMessage(message),
        }),
      );
      window.tanda?.logClientError({
        message,
        stack: event.error?.stack,
      });
    });

    window.addEventListener("unhandledrejection", (event) => {
      const reason = event.reason as Error | string;
      const message =
        typeof reason === "string"
          ? reason
          : reason?.message ?? deps.t("statusUnknownError");
      deps.showAlert(
        deps.t("statusRendererErrorDetail", {
          message: deps.formatAlertErrorMessage(message),
        }),
      );
      window.tanda?.logClientError({
        message,
        stack: typeof reason === "string" ? undefined : reason?.stack,
      });
    });

    await loadStartupWorkspace(deps, window.tanda);

    const confirmAppClose = async () => {
      const isHeadphonePlaying = Boolean(
        deps.playback.headphone.active && !deps.playback.headphone.active.paused,
      );
      const isMainPlaying = Boolean(
        deps.playback.main.active && !deps.playback.main.active.paused,
      );
      const backupRunning = deps.systemBackupStatus.state === "running";
      if (isHeadphonePlaying || isMainPlaying || backupRunning) {
        const message = isHeadphonePlaying || isMainPlaying
          ? backupRunning
            ? deps.t("confirmCloseWhilePlayingAndBackupRunning")
            : deps.t("confirmCloseWhilePlaying")
          : deps.t("confirmCloseWhileBackupRunning");
        if (!(await deps.showConfirmModal(message, deps.t("closeApp")))) return false;
      }
      const unsaved = deps.getVolatileUnsavedTandaSummary();
      if (unsaved.total > 0) {
        const message = unsaved.clipboardCount > 0 && unsaved.designerCount > 0
          ? deps.t("confirmCloseWithClipboardAndDesignerTandas", {
            clipboardCount: unsaved.clipboardCount,
            designerCount: unsaved.designerCount,
          })
          : unsaved.clipboardCount > 0
            ? deps.t("confirmCloseWithClipboardTandas", { count: unsaved.clipboardCount })
            : deps.t("confirmCloseWithDesignerTandas", { count: unsaved.designerCount });
        return deps.showConfirmModal(
          message,
          deps.t("closeApp"),
        );
      }
      return true;
    };

    if (deps.elements.closeAppBtn) {
      deps.elements.closeAppBtn.addEventListener("click", async () => {
        if (!(await confirmAppClose())) return;
        deps.allowAppClose = true;
        await window.tanda?.closeApp();
      });
    }

    deps.elements.clipboardClearBtn?.addEventListener("click", async () => {
      const result = await deps.showClipboardClearModal(
        deps.clipboardCollections, deps.activeClipboardCollectionId, deps.isReadOnlyCollectionId,
      );
      if (!result) {
        return;
      }
      const { collections: updated, removedIds } = applyClipboardClear(
        deps.clipboardCollections,
        {
          selectedIds: result.selectedIds,
          removeEmpty: result.removeEmpty,
          protectedIds: [
            "general",
            CLIPBOARD_NEW_ID,
            CLIPBOARD_TOP_ID,
            CLIPBOARD_LEAST_ID,
            CLIPBOARD_AVAILABLE_ID,
            CLIPBOARD_UNSTYLED_ID,
            CLIPBOARD_STYLE_REVIEW_ID,
          ],
        },
      );
      const selection = resolveClipboardSelectionAfterClear(
        updated, result.selectedIds, deps.activeClipboardCollectionId, deps.includedClipboardCollectionIds,
      );
      deps.includedClipboardCollectionIds = selection.includedCollectionIds;
      deps.activeClipboardCollectionId = selection.activeCollectionId;
      if (selection.clearRowSelection) {
        deps.selectedClipboardTrackId = null;
        deps.selectedClipboardTandaId = null;
      }
      deps.commitClipboardCollections(updated);
      if (removedIds.length > 0 || result.selectedIds.length > 0) {
        deps.setStatus(deps.t("statusClipboardCleared"));
      }
    });

    document.querySelector<HTMLSelectElement>("#rating-filter-mode")?.addEventListener("change", (event) => {
      deps.setRatingFilter({ mode: (event.target as HTMLSelectElement).value as RatingFilter["mode"], stars: deps.ratingFilter.stars });
    });
    document.querySelector("#rating-filter-clear")?.addEventListener("click", () => {
      deps.setRatingFilter({ mode: "any", stars: 1 });
      const details = document.querySelector<HTMLDetailsElement>("#rating-filter");
      if (details) details.open = false;
    });
    if (clipboardFilterInput) {
      clipboardFilterInput.value = deps.clipboardFilterText;
      clipboardFilterInput.addEventListener("input", () => {
        deps.setClipboardFilterTextState(clipboardFilterInput.value);
        void deps.renderClipboard();
      });
    }

    initializePlaylistPanelActions(deps);
    searchDiversityBtn?.addEventListener("click", () => {
      if (deps.searchDiversityRenderInFlight) {
        return;
      }
      deps.searchDiversityRenderInFlight = true;
      searchDiversityBtn.disabled = true;
      deps.setSearchDiversityModalVisible(true);
      void deps.renderSearchDiversityStats()
        .catch((error) => {
          deps.setStatus(
            deps.t("statusPrecomputeCompressionFailed", {
              message: error instanceof Error ? error.message : deps.t("statusUnknownError"),
            }),
          );
        })
        .finally(() => {
          deps.searchDiversityRenderInFlight = false;
          searchDiversityBtn.disabled = false;
        });
    });
    deps.elements.searchDiversityCloseBtn?.addEventListener("click", () => {
      deps.setSearchDiversityModalVisible(false);
    });
    deps.elements.searchDiversityModal?.addEventListener("click", (event) => {
      if (event.target === deps.elements.searchDiversityModal) {
        deps.setSearchDiversityModalVisible(false);
      }
    });

    window.tanda?.onAppCloseRequest(() => {
      void confirmAppClose().then((confirmClose) => {
        if (!confirmClose) {
          void window.tanda?.respondToCloseRequest(false);
          return;
        }
        deps.allowAppClose = true;
        void window.tanda?.respondToCloseRequest(true);
      });
    });

    settingsGeneralController.initialize();
    settingsCatalogController.initialize();
    libraryListInteractionsController.initialize();
    panelInteractionsController.initialize();
    playlistInteractionsController.initialize();
    appRuntimeController.initialize();
    settingsShellController.initialize();

    settingsSearchAudioController.initialize();
    deps.renderNowPlayingDynamicsControl();
    if (deps.elements.nowPlayingDynamicsControl) {
      const stopNowPlayingPropagation = (event: Event) => {
        event.stopPropagation();
      };
      deps.elements.nowPlayingDynamicsControl.addEventListener("pointerdown", stopNowPlayingPropagation);
      deps.elements.nowPlayingDynamicsControl.addEventListener("mousedown", stopNowPlayingPropagation);
      deps.elements.nowPlayingDynamicsControl.addEventListener("touchstart", stopNowPlayingPropagation);
      deps.elements.nowPlayingDynamicsControl.addEventListener("click", stopNowPlayingPropagation);
    }
    if (nowPlayingDynamicsMixInput) {
      nowPlayingDynamicsMixInput.value = deps.getAudioDynamicsDepthPercent().toString();
      nowPlayingDynamicsMixInput.addEventListener("pointerdown", (event) => {
        event.stopPropagation();
      });
      nowPlayingDynamicsMixInput.addEventListener("mousedown", (event) => {
        event.stopPropagation();
      });
      nowPlayingDynamicsMixInput.addEventListener("touchstart", (event) => {
        event.stopPropagation();
      });
      nowPlayingDynamicsMixInput.addEventListener("click", (event) => {
        event.stopPropagation();
      });
      nowPlayingDynamicsMixInput.addEventListener("input", () => {
        const next = Number.parseInt(nowPlayingDynamicsMixInput.value, 10);
        const clamped = Number.isFinite(next) ? Math.min(100, Math.max(0, next)) : 0;
        deps.setMainCompressionDepthPercent(clamped);
      });
    }
    settingsPlaylistController.initialize();
    initializeRemoteDisplayPairing(deps.t);
    const remoteEnabled = document.querySelector<HTMLInputElement>("#display-remote-enabled");
    const remoteConnection = document.getElementById("display-remote-connection");
    const remoteUrls = document.getElementById("display-remote-urls");
    const remoteToken = document.querySelector<HTMLInputElement>("#display-remote-token");
    const remoteStatus = document.getElementById("display-remote-status");
    if (remoteEnabled && remoteConnection && remoteUrls && remoteToken && remoteStatus) {
      const storageKey = "tanda-display-remote-enabled";
      const applyRemoteSetting = async () => {
        remoteEnabled.disabled = true;
        remoteStatus.textContent = "";
        try {
          const requested = remoteEnabled.checked;
          const status = await window.tanda?.setRemoteDisplayEnabled(requested);
          if (!status || status.running !== requested) throw new Error("Remote display service did not start");
          localStorage.setItem(storageKey, requested ? "1" : "0");
          remoteConnection.hidden = !status.running;
          remoteUrls.textContent = status.running ? [status.url, ...status.addresses].join(" · ") : "";
          remoteToken.value = status.running ? status.token : "";
          if (status.running && status.discoveryWarning) remoteStatus.textContent = deps.t("displayRemoteDiscoveryError");
        } catch (error) {
          remoteEnabled.checked = false;
          remoteConnection.hidden = true;
          remoteToken.value = "";
          remoteStatus.textContent = deps.t("displayRemoteError");
          console.warn("Could not apply remote display setting", error);
        } finally {
          remoteEnabled.disabled = false;
        }
      };
      remoteEnabled.checked = localStorage.getItem(storageKey) === "1";
      remoteEnabled.addEventListener("change", () => void applyRemoteSetting());
      if (remoteEnabled.checked) void applyRemoteSetting();
    }

    deps.elements.displayLagCalibrateBtn?.addEventListener("click", deps.openAvLagCalibration);
    deps.elements.displayLagModalClose?.addEventListener("click", deps.closeAvLagCalibration);
    deps.elements.displayLagModal?.addEventListener("click", (event) => {
      if (event.target === deps.elements.displayLagModal) {
        deps.closeAvLagCalibration();
      }
    });
    displayLagToggle?.addEventListener("click", async () => {
      displayLagToggle.disabled = true;
      try {
        if (deps.avLagCalibrationLoop.isRunning()) {
          deps.stopAvLagCalibration();
        } else {
          await deps.startAvLagCalibration();
        }
      } finally {
        displayLagToggle.disabled = false;
      }
    });
    displayLagModalInput?.addEventListener("input", () => {
      const value = Math.min(4, Math.max(0, Number.parseFloat(displayLagModalInput.value) || 0));
      const formatted = value.toFixed(3);
      localStorage.setItem(deps.DISPLAY_AV_LAG_KEY, formatted);
      deps.displayLagScheduler.setDelaySeconds(value);
      deps.lastDisplayPayloadSignature = "";
      deps.clearCalibrationFlashTimers();
      if (deps.elements.displayLagModalValue) {
        deps.elements.displayLagModalValue.value = formatted;
        deps.elements.displayLagModalValue.textContent = formatted;
      }
      if (deps.elements.displayLagInput) {
        deps.elements.displayLagInput.value = value.toString();
      }
      if (deps.elements.displayLagValue) {
        deps.elements.displayLagValue.value = formatted;
        deps.elements.displayLagValue.textContent = formatted;
      }
      deps.updateExternalDisplay();
    });

    deps.elements.clearPlayCountsBtn?.addEventListener("click", async () => {
      const confirmed = await deps.showConfirmModal(deps.t("confirmClearPlayCounts"));
      if (!confirmed) {
        return;
      }
      deps.clearPlayCounts();
    });

    libraryListInteractionsController.initializeClipboardCollectionForm(
      deps.elements.clipboardCollectionNameInput,
      deps.elements.clipboardCollectionAddBtn,
      (name) => {
        const id = crypto.randomUUID();
        deps.clipboardCollections.push({ id, name, trackIds: [], tandaIds: [] });
        deps.activeClipboardCollectionId = id;
        deps.includedClipboardCollectionIds = deps.includedClipboardCollectionIds.filter(
          (value) => value !== id,
        );
        deps.saveClipboardCollections();
        deps.renderClipboardCollections();
        deps.renderClipboard();
      },
    );

    let initializePatterns: (() => void) | undefined;
    if (playlistSequenceInput) {
      playlistSequenceInput.value = formatSequenceInput(deps.getPlaylistSequenceInput());
      const getSequenceError = (sequence: string) => {
        const validation = validateSequenceSyntax(sequence);
        if (!validation.ok) {
          return deps.t("playlistSequenceInvalidSyntax");
        }
        const parsed = parseSequence(sequence);
        const map = deps.getPlaylistStyleMap();
        const codeValidation = validateSequenceCodes(parsed, Object.keys(map));
        if (!codeValidation.ok) {
          return deps.t("playlistSequenceUnknownCodes", {
            codes: codeValidation.unknownCodes.join(", "),
          });
        }
        const unknownSubtype = parsed.flatMap(({ alternatives }) => alternatives)
          .find((alternative) => alternative.subtype && !getSequenceAlternativeStyles(alternative, map).length);
        return unknownSubtype ? deps.t("playlistPatternUnknownSubtype", { subtype: unknownSubtype.subtype! }) : "";
      };
      const applySequenceValidationState = () => {
        const message = getSequenceError(playlistSequenceInput.value);
        if (message) {
          playlistSequenceInput.dataset.invalid = "1";
          playlistSequenceInput.title = message;
          deps.setStatus(deps.t("statusPlaylistSequenceInvalid", { message }));
          return false;
        }
        delete playlistSequenceInput.dataset.invalid;
        playlistSequenceInput.title = "";
        return true;
      };
      playlistSequenceInput.addEventListener("input", () => {
        void applySequenceValidationState();
      });
      playlistSequenceInput.addEventListener("change", () => {
        if (!applySequenceValidationState()) {
          return;
        }
        playlistSequenceInput.value = formatSequenceInput(playlistSequenceInput.value);
        localStorage.setItem("tanda-playlist-sequence", playlistSequenceInput.value);
        deps.recomputePlaylistMismatches();
        deps.renderPlaylist();
      });
      void applySequenceValidationState();
      const { playlistCortinaSetSelect, tandaSizeInput } = deps.elements;
      if (playlistCortinaSetSelect && tandaSizeInput) {
        initializePatterns = () => initializePlaylistPatterns({
          sequence: playlistSequenceInput,
          cortina: playlistCortinaSetSelect,
          size: tandaSizeInput,
          readActiveSettings: () => ({
            sequence: deps.getPlaylistSequenceInput(),
            cortina: deps.getCortinaSet(),
            size: deps.getDefaultTandaSize(),
          }),
          getStyleMap: deps.getPlaylistStyleMap,
          validate: (sequence) => {
            const message = getSequenceError(sequence);
            if (message) deps.setStatus(deps.t("statusPlaylistSequenceInvalid", { message }));
            return !message;
          },
          canApply: () => deps.playlistPlayback.status === "idle" && deps.appMode !== "live",
          setStatus: deps.setStatus,
          t: deps.t,
        });
      }
    }

    deps.elements.cortinaStopBtn?.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (!deps.cortinaPlaying) {
        return;
      }
      deps.cortinaStopRequested = true;
      void deps.requestImmediateCortinaStop();
      deps.setCortinaControlsVisible(false);
      deps.updateNowPlayingDisplay();
    });
    deps.elements.cortinaPlayBtn?.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (!deps.cortinaPlaying) {
        return;
      }
      deps.cortinaStopRequested = false;
      deps.cortinaAllowFull = true;
      deps.cortinaAutoStopRevision += 1;
      deps.applyDynamicLevelToChannel("main");
      deps.setCortinaControlsVisible(true);
      deps.updateNowPlayingDisplay();
    });
    deps.cortinaPickerController.initialize();

    deps.initializeTrackEditor();

    attachModalDrag(deps.elements.trackEditor, () => true);
    attachModalDrag(deps.elements.cortinaModal, () => deps.appMode === "edit");

    window.tanda.onScanProgress((progress) => {
      settingsLibraryController.handleScanProgress(progress);
    });

    window.tanda.onRootRelocationProgress((progress) => {
      renderRootRelocationProgress(deps.elements, deps.t, progress);
    });

    window.tanda.onStartupFlowProgress((progress) => {
      settingsLibraryController.handleStartupFlowProgress(progress);
    });

    window.tanda.onPrecomputeCompressedProgress((progress) => {
      settingsLibraryController.handlePrecomputeProgress(progress);
    });

    deps.elements.nowPlayingSection?.addEventListener("click", async (event) => {
      if (shouldIgnoreNowPlayingSectionClick(event.target)) {
        return;
      }
      if (deps.appMode !== "prep" && deps.appMode !== "edit") {
        return;
      }
      const isHeadphonePlaying =
        deps.playback.headphone.active && !deps.playback.headphone.active.paused;
      const isMainPlaying = deps.playback.main.active && !deps.playback.main.active.paused;
      if (!isHeadphonePlaying && !isMainPlaying) {
        return;
      }
      const fadeMs = deps.getStopFadeSeconds() * 1000;
      const active = deps.resolveNowPlayingState();
      if (active?.channel === "headphone") {
        await deps.stopChannelPlayback("headphone", fadeMs);
        return;
      }
      await deps.stopChannelPlayback("main", fadeMs);
    });
    deps.elements.waveformContainer?.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      deps.seekToWaveformPosition(event, deps.elements.waveformContainer);
    });
    deps.elements.trackEditorWaveformContainer?.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      deps.seekToWaveformPosition(event, deps.elements.trackEditorWaveformContainer);
    });
    deps.initializeDiagnostics();

    deps.elements.playlistStartBtn?.addEventListener("click", () => {
      if (deps.playlistPlayback.status === "paused" && deps.playlistPlayback.resume) {
        deps.resumePlaylistPlayback();
        return;
      }
      deps.startPlaylistPlayback();
    });
    deps.elements.playlistStopBtn?.addEventListener("click", () => {
      void deps.stopPlaybackFromPlaylistControls();
    });

    deps.elements.addMusicBtn?.addEventListener("click", async () => {
      const selected = await window.tanda?.pickRoot("music");
      if (!selected) {
        return;
      }
      await window.tanda?.addRoot("music", selected);
      deps.setStatus(deps.t("statusAddedMusic", { path: selected }));
      await deps.renderRoots();
      await deps.updateLegacyImport(selected);
    });

    const runMusicRootRelocation = async (mode: "copy" | "move") => {
      if (!window.tanda) return;
      const isHeadphonePlaying = Boolean(
        deps.playback.headphone.active && !deps.playback.headphone.active.paused,
      );
      const isMainPlaying = Boolean(
        deps.playback.main.active && !deps.playback.main.active.paused,
      );
      if (isHeadphonePlaying || isMainPlaying) {
        deps.setStatus(deps.t("relocateMusicPlaybackBlocked"));
        return;
      }
      const selected = await window.tanda.pickRoot("music");
      if (!selected) return;
      const selectedKinds = await deps.showRootRelocationOptionsModal(mode, selected, deps.libraryWorkflowRoots);
      if (!selectedKinds) return;
      if (deps.elements.relocateMusicRootsBtn) deps.elements.relocateMusicRootsBtn.disabled = true;
      if (deps.elements.copyMusicRootsBtn) deps.elements.copyMusicRootsBtn.disabled = true;
      deps.elements.rootRelocationProgress?.classList.remove("hidden");
      if (deps.elements.rootRelocationProgressLabel) {
        deps.elements.rootRelocationProgressLabel.textContent = deps.t("rootRelocationProgressPreparing");
      }
      deps.elements.rootRelocationProgressBar?.removeAttribute("value");
      if (deps.elements.rootRelocationProgressPath) deps.elements.rootRelocationProgressPath.textContent = "";
      deps.setStatus(deps.t(mode === "copy" ? "copyMusicRunning" : "relocateMusicRunning"));
      try {
        const result = await window.tanda.relocateMusicRoots(selected, mode, selectedKinds);
        if (!result.ok) {
          const message = result.error ?? deps.t("statusUnknownError");
          if (deps.elements.rootRelocationProgressLabel) {
            deps.elements.rootRelocationProgressLabel.textContent = deps.t("relocateMusicFailed", {
              message,
            });
          }
          if (deps.elements.rootRelocationProgressBar) {
            deps.elements.rootRelocationProgressBar.max = 1;
            deps.elements.rootRelocationProgressBar.value = 0;
          }
          if (deps.elements.rootRelocationProgressPath) {
            deps.elements.rootRelocationProgressPath.textContent = message;
            deps.elements.rootRelocationProgressPath.title = message;
          }
          deps.setStatus(
            deps.t("relocateMusicFailed", {
              message,
            }),
          );
          return;
        }
        deps.trackCache.clear();
        deps.tandaCache.clear();
        await deps.renderRoots();
        await deps.refreshSearch();
        await deps.loadTandaDrafts();
        if (selectedKinds.includes("cortina")) await deps.loadCortinaSets();
        deps.renderPlaylist();
        deps.renderAllLists();
        if (deps.elements.rootRelocationProgressLabel) {
          deps.elements.rootRelocationProgressLabel.textContent = deps.t("rootRelocationProgressComplete");
        }
        if (deps.elements.rootRelocationProgressBar) {
          deps.elements.rootRelocationProgressBar.value = deps.elements.rootRelocationProgressBar.max;
        }
        if (deps.elements.rootRelocationProgressPath) deps.elements.rootRelocationProgressPath.textContent = "";
        deps.setStatus(
          result.warnings.length > 0
            ? deps.t("relocateMusicCompleteWarning", {
                roots: result.rootsMoved,
                tracks: result.tracksMoved,
                message: result.warnings.join(" "),
              })
            : deps.t(mode === "copy" ? "copyMusicComplete" : "relocateMusicComplete", {
                roots: result.rootsMoved,
                tracks: result.tracksMoved,
                path: result.destination,
              }),
        );
      } finally {
        if (deps.elements.relocateMusicRootsBtn) deps.elements.relocateMusicRootsBtn.disabled = false;
        if (deps.elements.copyMusicRootsBtn) deps.elements.copyMusicRootsBtn.disabled = false;
      }
    };

    deps.elements.copyMusicRootsBtn?.addEventListener("click", () => {
      void runMusicRootRelocation("copy");
    });
    deps.elements.relocateMusicRootsBtn?.addEventListener("click", () => {
      void runMusicRootRelocation("move");
    });

    deps.elements.addCortinaBtn?.addEventListener("click", async () => {
      const selected = await window.tanda?.pickRoot("cortina");
      if (!selected) {
        return;
      }
      await window.tanda?.addRoot("cortina", selected);
      deps.setStatus(deps.t("statusAddedCortina", { path: selected }));
      await deps.renderRoots();
      await deps.updateLegacyImport(selected);
    });

    deps.elements.addBackgroundsBtn?.addEventListener("click", async () => {
      const selected = await window.tanda?.pickRoot("background");
      if (!selected) {
        return;
      }
      await window.tanda?.addRoot("background", selected);
      deps.setStatus(deps.t("statusAddedBackground", { path: selected }));
      await deps.renderRoots();
    });

    deps.elements.dataLocationChooseBtn?.addEventListener("click", async () => {
      if (!window.tanda) {
        return;
      }
      if (deps.playlistPlayback.status !== "idle") {
        deps.setStatus(deps.t("statusDataLocationDuringPlayback"));
        return;
      }
      const selected = await window.tanda.pickDataLocation();
      if (!selected) {
        return;
      }
      const confirmed = await deps.showConfirmModal(
        deps.t("confirmDataLocationChange", { path: selected }),
      );
      if (!confirmed) {
        return;
      }
      const result = await window.tanda.setDataLocation(selected);
      deps.setStatus(deps.t("statusDataLocationChanged", { path: result.path }));
      deps.trackCache.clear();
      deps.tandaCache.clear();
      deps.clipboardTracks = [];
      deps.clipboardTandas = [];
      deps.resetPlaylistForLibraryChange();
      await deps.renderRoots();
      await deps.renderDataLocation();
      await deps.updateLegacyImport(result.path);
      await deps.renderDiagnosticsPaths();
      await deps.renderFfmpegToolsDir();
      await deps.renderDiagnosticsDataReadiness();
      deps.renderClipboard();
      deps.renderPlaylist();
      deps.refreshSearch();
    });

    deps.elements.legacyImportButton?.addEventListener("click", async () => {
      if (!window.tanda || !deps.legacyImportRootPath) {
        return;
      }
      const api = window.tanda;
      const importRootPath = deps.legacyImportRootPath;
      await deps.withLibraryMaintenanceProgress(deps.elements.legacyImportButton!, "import", async () => {
        const confirmed = await deps.showConfirmModal(
          deps.t("confirmLegacyImport", { path: importRootPath }),
        );
        if (!confirmed) {
          return;
        }
        await deps.applyStoredLegacyStyleMappingsForImport();
        const result = await api.importLegacy(importRootPath);
        deps.libraryWorkflowLegacyStylesReviewed = true;
        deps.libraryWorkflowLegacyImported = result.tracksAdded + result.tracksUpdated + result.tandasImported > 0;
        deps.libraryWorkflowAnalysisCompleted = false;
        deps.libraryWorkflowReadiness = "idle";
        const importMessage = deps.t("statusLegacyImportDone", {
          tandas: result.tandasImported,
          added: result.tracksAdded,
          updated: result.tracksUpdated,
          missing: result.missingTracks,
        });
        if (deps.elements.legacyImportResult) {
          deps.elements.legacyImportResult.textContent = importMessage;
        }
        deps.renderLibraryWorkflow();
        deps.setStatus(importMessage);
        if (result.missingFiles) {
          settingsLibraryController.updateScanIssues(result.missingFiles);
        }
        await deps.loadTandaDrafts();
        await deps.refreshNewCollectionTracks();
        await deps.loadCortinaSets();
        await deps.updateLegacyImport(result.rootPath);
        await deps.refreshSearch();
        await deps.renderDiagnosticsDataReadiness();
        deps.renderAllLists();
      });
    });
    deps.elements.legacyReadinessButton?.addEventListener("click", () => {
      void deps.verifyLegacyReadiness();
    });
    deps.libraryWorkflowStepToggles.forEach((toggle) => {
      toggle.addEventListener("click", () => {
        const stepKey = (toggle.dataset.stepToggle ?? "") as LibraryWorkflowStepKey;
        deps.toggleLibraryWorkflowStep(stepKey);
      });
    });
    deps.libraryWorkflowStepMarkers.forEach((marker) => {
      marker.addEventListener("click", (event) => {
        event.stopPropagation();
        const stepKey = (marker.dataset.stepExpand ?? "") as LibraryWorkflowStepKey;
        if (!stepKey) {
          return;
        }
        deps.expandLibraryWorkflowStep(stepKey);
      });
    });
    document.querySelector("#library-styles-done")?.addEventListener("click", () => {
      localStorage.setItem("tanda-styles-defined", "1");
      deps.expandLibraryWorkflowStep(deps.legacyImportRootPath ? "legacy-styles" : "analysis");
    });
    deps.libraryRootsDoneButton?.addEventListener("click", () => {
      deps.expandLibraryWorkflowStep("styles");
    });
    deps.legacyStyleReviewDoneButton?.addEventListener("click", () => {
      deps.libraryWorkflowLegacyStylesReviewed = true;
      deps.renderLibraryWorkflow();
      deps.scrollLibraryWorkflowToTop();
    });
    deps.legacyStylesButton?.addEventListener("click", async () => {
      await deps.loadLegacyStylesForDisplay();
    });

    deps.exportTandasBtn?.addEventListener("click", async () => {
      if (!window.tanda || !deps.tandaExportResult) {
        return;
      }
      deps.tandaExportResult.textContent = deps.t("tandaExportRunning");
      const result = await window.tanda.exportTandasData();
      if (result.cancelled) {
        deps.tandaExportResult.textContent = deps.t("playlistTransferCancelled");
        return;
      }
      if (!result.ok) {
        deps.tandaExportResult.textContent = deps.t("tandaExportFailed", {
          message: result.error ?? deps.t("statusUnknownError"),
        });
        return;
      }
      deps.tandaExportResult.textContent = deps.t("tandaExportDone", { path: result.path });
    });

    settingsLibraryController.initializeActions({
      verifyCachedFilesBtn: deps.verifyCachedFilesBtn,
      clearCachedFilesBtn: deps.clearCachedFilesBtn,
      revealCompressionSettings: async () => {
        await deps.setSettingsOpen(true);
        activateSettingsTab(deps.tabButtons, deps.tabPanels, "library");
        await new Promise<void>((resolve) => {
          window.requestAnimationFrame(() => {
            window.requestAnimationFrame(() => {
              scrollSettingsContentTo(deps.elements.settingsContent, deps.derivedCachesSection, "auto");
              pulseSettingsSection(deps.derivedCachesSection);
              resolve();
            });
          });
        });
      },
      hasApi: () => Boolean(window.tanda),
      confirmClearCache: () => deps.showConfirmModal(deps.t("confirmEraseCachedFiles"), deps.t("eraseCachedFiles")),
      confirmSystemImport: () => deps.showConfirmModal(deps.t("confirmSystemImport"), deps.t("systemImport")),
    });

    deps.initializePlaylistTransfer();

    deps.resetDbBtn?.addEventListener("click", async () => {
      const confirmed = await deps.showConfirmModal(
        deps.t("confirmEraseDatabase"),
        deps.t("eraseDatabase"),
      );
      if (!confirmed) {
        return;
      }
      const result = await window.tanda?.resetDatabase();
      if (result?.ok) {
        deps.setStatus(deps.t("statusDatabaseErased"));
        await deps.renderRoots();
        await deps.renderDeletedTracks();
        await deps.loadStyles();
        await deps.refreshSearch();
        deps.renderAllLists();
      }
    });
    deps.undeleteTracksButton?.addEventListener("click", async () => {
      if (!window.tanda || !deps.undeleteTracksList) return;
      const ids = Array.from(
        deps.undeleteTracksList.querySelectorAll<HTMLInputElement>('input[type="checkbox"]:checked'),
      ).map((input) => input.value);
      if (ids.length === 0) return;
      const result = await window.tanda.restoreDeletedTracks(ids);
      if (deps.undeleteTracksResult) {
        deps.undeleteTracksResult.textContent = deps.t("undeleteTracksRestored", { count: result.restored });
      }
      deps.trackCache.clear();
      deps.tandaCache.clear();
      await deps.renderDeletedTracks();
      await deps.loadTandaDrafts();
      await deps.refreshNewCollectionTracks();
      await deps.refreshSearch();
      deps.renderAllLists();
    });

    await restoreStartupViews(deps, window.tanda);
    initializePatterns?.();
    deps.initializeBpm(window.tanda);
    document.querySelector("#style-open-review")?.addEventListener("click", async () => {
      await deps.refreshUnstyledCollection();
      deps.renderClipboardCollections();
      const review = deps.clipboardCollectionsTabs?.querySelector<HTMLButtonElement>('[data-collection-id="style-review"]');
      if (!review || !deps.elements.modeSelect || deps.elements.modeSelect.disabled) return;
      deps.elements.closeSettingsBtn?.click();
      if (deps.appMode !== "edit") {
        deps.elements.modeSelect.value = "edit";
        deps.elements.modeSelect.dispatchEvent(new Event("change", { bubbles: true }));
      }
      deps.activatePanelTab(deps.clipPanel, "clip-tracks");
      review.click();
    });
    await deps.startBpm();
    window.setInterval(deps.updateNowPlayingDisplay, 200);
    window.setInterval(deps.maybeAutoCenterPlaylist, 5000);
  };

  return { init };
};
