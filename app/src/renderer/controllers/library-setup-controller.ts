import { setRemoveButtonIcon } from "../modules/remove-button.js";
import type { PlaylistPlaybackState } from "../playback-types.js";
import type { TandaDraft } from "../domain.js";
import type { AppApi, LibraryRoot } from "../../shared/types.js";
import type { queryRendererElements } from "../modules/renderer-elements.js";
import { scrollSettingsContentTo } from "../modules/settings-view.js";
import { deriveLibraryWorkflow,getLibraryWorkflowGuidanceKey,resolveLibraryWorkflowExpandedStep,type LibraryWorkflowReadiness,type LibraryWorkflowStepKey } from "../modules/library-workflow.js";
import { type OutputMode } from "../state/renderer-ui-store.js";
import { displayArtistName } from "../../shared/tanda-utils.js";

type TrackRow = import("../../shared/types").TrackRow;

interface LibrarySetupControllerDependencies {
  readonly libraryWorkflowPanels: Map<LibraryWorkflowStepKey, HTMLDivElement | null>;
  readonly libraryRootsSection: HTMLDivElement | null;
  readonly styleFamiliesSection: HTMLDivElement | null;
  readonly legacyStyleReviewSection: HTMLDivElement | null;
  readonly libraryLegacyImportSection: HTMLDivElement | null;
  readonly libraryStartupFlowSection: HTMLDivElement | null;
  readonly libraryScanSection: HTMLDivElement | null;
  readonly libraryVerifySection: HTMLDivElement | null;
  legacyImportRootPath: string | null;
  readonly legacyStylesResult: HTMLDivElement | null;
  readonly t: (key: string, params?: Record<string, string | number>) => string;
  legacyStyleRows: { value: string; normalized: string; count: number; mappedTo: string; }[];
  readonly renderLegacyStyleMappingTable: () => void;
  readonly refreshLegacyStyleRows: () => Promise<void>;
  readonly libraryWorkflowGuidance: HTMLDivElement | null;
  readonly libraryWorkflowDetail: HTMLDivElement | null;
  readonly libraryWorkflowSteps: HTMLElement[];
  libraryWorkflowRoots: LibraryRoot[];
  libraryWorkflowAnalysisCompleted: boolean;
  libraryWorkflowLegacyImported: boolean;
  libraryWorkflowLegacyStylesReviewed: boolean;
  libraryWorkflowReadiness: LibraryWorkflowReadiness;
  readonly libraryWorkflowStepToggles: HTMLButtonElement[];
  readonly libraryWorkflowEmptyDetail: HTMLDivElement | null;
  readonly legacyStyleReviewDoneButton: HTMLButtonElement | null;
  readonly settingsContent: HTMLElement | null;
  readonly libraryWorkflowShell: HTMLDivElement | null;
  readonly setStatus: (message: string) => void;
  readonly appMode: OutputMode;
  readonly isMainPlaybackActive: () => boolean;
  readonly hasMainPlaybackRequest: () => boolean;
  readonly playlistPlayback: PlaylistPlaybackState;
  readonly modeSelect: HTMLSelectElement | null;
  readonly rootList: HTMLDivElement | null;
  readonly rootBanner: HTMLDivElement | null;
  readonly rootBannerText: HTMLDivElement | null;
  readonly relocateMusicRootsBtn: HTMLButtonElement | null;
  readonly copyMusicRootsBtn: HTMLButtonElement | null;
  readonly showConfirmModal: (message: string, confirmLabel?: string, options?: { title?: string; cancelLabel?: string; alternate?: { label: string; select: () => void; }; }) => Promise<boolean>;
  readonly trackCache: Map<string, TrackRow>;
  readonly tandaCache: Map<string, TandaDraft>;
  readonly loadStyles: () => Promise<void>;
  readonly loadTandaDrafts: () => Promise<void>;
  readonly loadCortinaSets: () => Promise<void>;
  readonly refreshNewCollectionTracks: () => Promise<void>;
  readonly refreshSearch: () => Promise<void>;
  readonly renderDiagnosticsDataReadiness: () => Promise<void>;
  readonly renderClipboard: () => Promise<void>;
  readonly renderPlaylist: () => void;
  readonly renderAllLists: () => void;
  readonly undeleteTracksList: HTMLDivElement | null;
  readonly undeleteTracksButton: HTMLButtonElement | null;
  readonly dataLocationPathInput: HTMLInputElement | null;
  readonly legacyImportSection: HTMLDivElement | null;
  readonly legacyImportDescription: HTMLParagraphElement | null;
  readonly legacyImportResult: HTMLDivElement | null;
  readonly legacyReadinessResult: HTMLDivElement | null;
  readonly legacyStyleTools: HTMLDivElement | null;
}

export const createLibrarySetupController = (deps: LibrarySetupControllerDependencies) => {
  let panelsMounted = false;
  let expandedStep: LibraryWorkflowStepKey | null = null;
  let initialExpansionApplied = false;
  const rootList = deps.rootList;
  const undeleteTracksButton = deps.undeleteTracksButton;
  const undeleteTracksList = deps.undeleteTracksList;
  const mountLibraryWorkflowPanels = () => {
    if (panelsMounted) {
      return;
    }
    deps.libraryWorkflowPanels.get("roots")?.appendChild(deps.libraryRootsSection ?? document.createElement("div"));
    const legacyStylesPanel = deps.libraryWorkflowPanels.get("legacy-styles");
    if (legacyStylesPanel) {
      if (deps.styleFamiliesSection) {
        deps.libraryWorkflowPanels.get("styles")?.appendChild(deps.styleFamiliesSection);
      }
      if (deps.legacyStyleReviewSection) {
        legacyStylesPanel.appendChild(deps.legacyStyleReviewSection);
      }
    }
    deps.libraryWorkflowPanels
      .get("legacy-import")
      ?.appendChild(deps.libraryLegacyImportSection ?? document.createElement("div"));
    const analysisPanel = deps.libraryWorkflowPanels.get("analysis");
    if (analysisPanel) {
      if (deps.libraryStartupFlowSection) {
        analysisPanel.appendChild(deps.libraryStartupFlowSection);
      }
      if (deps.libraryScanSection) {
        analysisPanel.appendChild(deps.libraryScanSection);
      }
    }
    deps.libraryWorkflowPanels
      .get("verify")
      ?.appendChild(deps.libraryVerifySection ?? document.createElement("div"));
    panelsMounted = true;
  };

  const loadLegacyStylesForDisplay = async () => {
    if (!window.tanda || !deps.legacyImportRootPath || !deps.legacyStylesResult) {
      return;
    }
    deps.legacyStylesResult.textContent = deps.t("legacyStylesLoading");
    const result = await window.tanda.listLegacyStyles(deps.legacyImportRootPath);
    if (!result.ok) {
      deps.legacyStylesResult.textContent = deps.t("legacyStylesUnavailable");
      deps.legacyStyleRows = [];
      deps.renderLegacyStyleMappingTable();
      return;
    }
    if (result.styles.length === 0) {
      deps.legacyStylesResult.textContent = deps.t("legacyStylesNoneFound");
      deps.legacyStyleRows = [];
      deps.renderLegacyStyleMappingTable();
      return;
    }
    await deps.refreshLegacyStyleRows();
  };

  const renderLibraryWorkflow = () => {
    if (!deps.libraryWorkflowGuidance || !deps.libraryWorkflowDetail || deps.libraryWorkflowSteps.length === 0) {
      return;
    }
    mountLibraryWorkflowPanels();
    const state = {
      hasMusicRoot: deps.libraryWorkflowRoots.some((root) => root.kind === "music"),
      hasCortinaRoot: deps.libraryWorkflowRoots.some((root) => root.kind === "cortina"),
      stylesDefined: localStorage.getItem("tanda-styles-defined") === "1" || deps.libraryWorkflowAnalysisCompleted || deps.libraryWorkflowLegacyImported,
      legacyDetected: Boolean(deps.legacyImportRootPath),
      legacyStylesReviewed: deps.libraryWorkflowLegacyStylesReviewed,
      legacyImported: deps.libraryWorkflowLegacyImported,
      analysisCompleted: deps.libraryWorkflowAnalysisCompleted,
      readiness: deps.libraryWorkflowReadiness,
    };
    expandedStep = resolveLibraryWorkflowExpandedStep(
      state,
      expandedStep,
      initialExpansionApplied,
    );
    initialExpansionApplied = true;
    const workflow = deriveLibraryWorkflow(state);
    deps.libraryWorkflowSteps.forEach((stepEl) => {
      stepEl.classList.toggle("hidden", !state.legacyDetected && (stepEl.dataset.step === "legacy-styles" || stepEl.dataset.step === "legacy-import"));
      const status = workflow.steps.find((step) => step.key === stepEl.dataset.step)?.status ?? "pending";
      stepEl.classList.toggle("completed", status === "complete");
      stepEl.classList.toggle("current", status === "current");
      stepEl.classList.toggle("attention", status === "attention");
      stepEl.classList.toggle("optional", status === "optional");
      stepEl.classList.toggle("expanded", stepEl.dataset.step === expandedStep);
    });
    deps.libraryWorkflowStepToggles.forEach((toggle) => {
      const stepKey = (toggle.dataset.stepToggle ?? "") as LibraryWorkflowStepKey;
      const expanded = stepKey === expandedStep;
      const label = deps.t(expanded ? "libraryWorkflowCollapseStep" : "libraryWorkflowExpandStep");
      toggle.setAttribute("aria-expanded", expanded ? "true" : "false");
      toggle.setAttribute("aria-label", label);
      toggle.title = label;
      const labelEl = toggle.querySelector<HTMLElement>(".library-workflow-step-toggle-label");
      if (labelEl) {
        labelEl.textContent = label;
      }
    });
    deps.libraryWorkflowGuidance.textContent = deps.t(
      getLibraryWorkflowGuidanceKey(state, expandedStep),
    );
    deps.libraryWorkflowEmptyDetail?.classList.toggle(
      "hidden",
      expandedStep !== null,
    );
    deps.libraryWorkflowPanels.forEach((panel, key) => {
      panel?.classList.toggle("hidden", key !== expandedStep);
    });
    deps.legacyStyleReviewSection?.classList.toggle("hidden", !deps.legacyImportRootPath);
    deps.libraryLegacyImportSection?.classList.toggle("hidden", !deps.legacyImportRootPath);
    if (deps.legacyStyleReviewDoneButton) {
      deps.legacyStyleReviewDoneButton.disabled = !deps.legacyImportRootPath;
    }
    if (
      expandedStep === "legacy-styles" &&
      deps.legacyImportRootPath &&
      deps.legacyStyleRows.length === 0 &&
      !deps.legacyStylesResult?.textContent?.trim()
    ) {
      void loadLegacyStylesForDisplay();
    }
  };

  const scrollLibraryWorkflowToTop = () => {
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        scrollSettingsContentTo(deps.settingsContent, deps.libraryWorkflowShell);
      });
    });
  };

  let libraryMaintenanceBusy = false;
  const blockPlaybackForLibraryMaintenance = () => {
    if (!libraryMaintenanceBusy) return false;
    deps.setStatus(deps.t("libraryOperationInProgress"));
    return true;
  };
  const withLibraryMaintenanceProgress = async (
    button: HTMLButtonElement,
    operation: "import" | "remove",
    run: () => Promise<void>,
    rootId?: string,
  ) => {
    if (libraryMaintenanceBusy) return;
    if (deps.appMode === "live" || deps.isMainPlaybackActive() || deps.hasMainPlaybackRequest() || deps.playlistPlayback.status === "playing") {
      deps.setStatus(deps.t("libraryOperationPlaybackBlocked"));
      return;
    }
    libraryMaintenanceBusy = true;
    const modeWasDisabled = deps.modeSelect?.disabled ?? false;
    if (deps.modeSelect) deps.modeSelect.disabled = true;
    button.disabled = true;
    if (button.nextElementSibling?.classList.contains("library-maintenance-progress")) button.nextElementSibling.remove();
    const indicator = document.createElement("span");
    indicator.className = "library-maintenance-progress";
    indicator.setAttribute("role", "status");
    indicator.style.marginInlineStart = "0.5em";
    let lastPercent = 0;
    let failed = false;
    const update = (percent: number) => {
      lastPercent = percent;
      indicator.textContent = deps.t("libraryOperationProgress", { percent });
    };
    update(0);
    button.after(indicator);
    const unsubscribe = window.tanda?.onLibraryMaintenanceProgress(progress => {
      if ((progress.operation === operation || (operation === "remove" && progress.operation === "preview"))
        && progress.rootId === rootId) update(progress.operation === "preview" ? 0 : progress.percent);
    });
    try {
      await run();
    } catch (error) {
      failed = true;
      indicator.textContent = deps.t("statusRendererErrorDetail", {
        message: error instanceof Error ? error.message : String(error),
      });
      deps.setStatus(indicator.textContent);
    } finally {
      unsubscribe?.();
      if (!failed && lastPercent === 0) indicator.remove();
      button.disabled = false;
      if (deps.modeSelect) deps.modeSelect.disabled = modeWasDisabled;
      libraryMaintenanceBusy = false;
    }
  };

  const renderRoots = async () => {
    if (!window.tanda || !rootList || !deps.rootBanner || !deps.rootBannerText) {
      return;
    }
    const roots = await window.tanda.listRoots();
    deps.libraryWorkflowRoots = roots;
    if (deps.relocateMusicRootsBtn) {
      deps.relocateMusicRootsBtn.disabled = !roots.some((root) => root.kind === "music");
    }
    if (deps.copyMusicRootsBtn) {
      deps.copyMusicRootsBtn.disabled = !roots.some((root) => root.kind === "music");
    }
    if (!roots.some((root) => root.kind === "music") || !roots.some((root) => root.kind === "cortina")) {
      deps.libraryWorkflowLegacyStylesReviewed = false;
      deps.libraryWorkflowLegacyImported = false;
      deps.libraryWorkflowAnalysisCompleted = false;
      deps.libraryWorkflowReadiness = "idle";
    }
    rootList.innerHTML = "";
    if (roots.length === 0) {
      deps.rootBannerText.textContent = deps.t("statusNoRoots");
      deps.rootBanner.classList.add("visible");
    } else {
      const missing = roots.filter((root) => !root.available);
      if (missing.length > 0) {
        deps.rootBannerText.textContent = deps.t("statusMissingRoots");
        deps.rootBanner.classList.add("visible");
      } else {
        deps.rootBanner.classList.remove("visible");
      }
    }

    roots.forEach((root) => {
      const row = document.createElement("div");
      row.className = "root-row";
      const label = document.createElement("span");
      label.textContent = root.label;
      const kind = document.createElement("span");
      kind.textContent =
        root.kind === "music"
          ? deps.t("rootMusic")
          : root.kind === "cortina"
            ? deps.t("rootCortina")
            : deps.t("rootBackground");
      const status = document.createElement("span");
      status.className = root.available ? "ok" : "missing";
      status.textContent = root.available ? deps.t("rootAvailable") : deps.t("rootMissing");
      const path = document.createElement("span");
      path.className = "path";
      path.textContent = root.path;
      path.title = root.path;
      const removeBtn = document.createElement("button");
      setRemoveButtonIcon(removeBtn, deps.t("removeRootButton"));
      removeBtn.addEventListener("click", async () => {
        await withLibraryMaintenanceProgress(removeBtn, "remove", async () => {
          const preview = await window.tanda?.getRootRemovalPreview(root.id);
          if (!preview) {
            return;
          }
          const confirmed = await deps.showConfirmModal(
            deps.t("confirmRemoveRoot", {
              kind:
                preview.kind === "music"
                  ? deps.t("rootMusic")
                  : preview.kind === "cortina"
                    ? deps.t("rootCortina")
                    : deps.t("rootBackground"),
              path: preview.path,
              tracks: preview.trackCount,
              tandas: preview.tandaCount,
              playlists: preview.playlistCount,
            }),
            deps.t("removeRootButton"),
          );
          if (!confirmed) {
            return;
          }
          const result = await window.tanda?.removeRoot(root.id);
          if (!result?.removed) {
            return;
          }
          deps.trackCache.clear();
          deps.tandaCache.clear();
          await renderRoots();
          await deps.loadStyles();
          await deps.loadTandaDrafts();
          await deps.loadCortinaSets();
          await deps.refreshNewCollectionTracks();
          await deps.refreshSearch();
          await deps.renderDiagnosticsDataReadiness();
          deps.renderClipboard();
          deps.renderPlaylist();
          deps.renderAllLists();
          deps.setStatus(
            deps.t("statusRootRemoved", {
              path: result.path,
              tracks: result.trackCount,
              tandas: result.tandaCount,
            }),
          );
        }, root.id);
      });
      row.append(label, kind, status, path, removeBtn);
      rootList.appendChild(row);
    });
    renderLibraryWorkflow();
  };

  const renderDeletedTracks = async () => {
    if (!window.tanda || !undeleteTracksList || !undeleteTracksButton) return;
    const rows = await window.tanda.listDeletedTracks();
    undeleteTracksList.innerHTML = "";
    undeleteTracksButton.disabled = true;
    if (rows.length === 0) {
      const empty = document.createElement("p");
      empty.className = "settings-note";
      empty.textContent = deps.t("undeleteTracksEmpty");
      undeleteTracksList.appendChild(empty);
      return;
    }
    rows.forEach((track) => {
      const label = document.createElement("label");
      label.className = "undelete-track-row";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.value = track.id;
      checkbox.addEventListener("change", () => {
        undeleteTracksButton.disabled =
          !undeleteTracksList.querySelector<HTMLInputElement>('input[type="checkbox"]:checked');
      });
      const text = document.createElement("span");
      text.textContent = deps.t("undeleteTrackLabel", {
        title: track.title || deps.t("unknownTitle"),
        artist: displayArtistName(track.artist) || deps.t("unknownArtist"),
      });
      label.append(checkbox, text);
      undeleteTracksList.appendChild(label);
    });
  };

  const renderDataLocation = async () => {
    if (!window.tanda || !deps.dataLocationPathInput) {
      return;
    }
    const data = await window.tanda.getDataLocation();
    deps.dataLocationPathInput.value = data.path;
    deps.dataLocationPathInput.title = data.path;
  };

  const updateLegacyImport = async (candidatePath?: string | null) => {
    if (!window.tanda || !deps.legacyImportSection || !deps.legacyImportDescription) {
      return;
    }
    const previousRootPath = deps.legacyImportRootPath;
    const result = await window.tanda.detectLegacy(candidatePath ?? null);
    if (result.available) {
      if (previousRootPath && previousRootPath !== result.rootPath) {
        deps.libraryWorkflowLegacyStylesReviewed = false;
        deps.libraryWorkflowLegacyImported = false;
        deps.libraryWorkflowAnalysisCompleted = false;
        deps.libraryWorkflowReadiness = "idle";
        if (deps.legacyImportResult) {
          deps.legacyImportResult.textContent = "";
        }
      }
      deps.legacyImportRootPath = result.rootPath;
      deps.legacyImportSection.classList.remove("hidden");
      deps.legacyImportDescription.textContent = deps.t("legacyImportDetected", {
        path: result.rootPath,
      });
      if (deps.legacyReadinessResult && !deps.legacyReadinessResult.textContent) {
        deps.legacyReadinessResult.textContent = "";
      }
      if (deps.legacyStylesResult && !deps.legacyStylesResult.textContent) {
        deps.legacyStylesResult.textContent = "";
      }
      deps.legacyStyleTools?.classList.remove("hidden");
      deps.renderLegacyStyleMappingTable();
    } else {
      deps.legacyImportRootPath = null;
      deps.libraryWorkflowLegacyStylesReviewed = false;
      deps.libraryWorkflowLegacyImported = false;
      deps.legacyImportDescription.textContent = "";
      if (deps.legacyImportResult) {
        deps.legacyImportResult.textContent = "";
      }
      if (deps.legacyReadinessResult) {
        deps.legacyReadinessResult.textContent = "";
      }
      if (deps.legacyStylesResult) {
        deps.legacyStylesResult.textContent = "";
      }
      deps.legacyStyleTools?.classList.add("hidden");
      deps.legacyStyleRows = [];
      deps.renderLegacyStyleMappingTable();
      deps.legacyImportSection.classList.add("hidden");
    }
    renderLibraryWorkflow();
  };

  return {
    resetLibraryWorkflowExpansion: () => {
      expandedStep = null;
      initialExpansionApplied = false;
    },
    toggleLibraryWorkflowStep: (step: LibraryWorkflowStepKey) => {
      expandedStep = expandedStep === step ? null : step;
      renderLibraryWorkflow();
    },
    expandLibraryWorkflowStep: (step: LibraryWorkflowStepKey) => {
      expandedStep = step;
      renderLibraryWorkflow();
    },
    renderLibraryWorkflow,
    blockPlaybackForLibraryMaintenance,
    updateLegacyImport,
    renderRoots,
    renderDataLocation,
    renderDeletedTracks,
    withLibraryMaintenanceProgress,
    scrollLibraryWorkflowToTop,
    loadLegacyStylesForDisplay,
  };
};
export const renderRootRelocationProgress = (
  elements: Pick<ReturnType<typeof queryRendererElements>,
    "rootRelocationProgress" | "rootRelocationProgressLabel"
    | "rootRelocationProgressBar" | "rootRelocationProgressPath">,
  translate: (key: string, params?: Record<string, string | number>) => string,
  progress: Parameters<Parameters<AppApi["onRootRelocationProgress"]>[0]>[0],
) => {
  elements.rootRelocationProgress?.classList.remove("hidden");
  if (elements.rootRelocationProgressLabel) {
    elements.rootRelocationProgressLabel.textContent =
      progress.stage === "copying"
        ? translate("rootRelocationProgressCopying", {
            completed: progress.completed,
            total: progress.total,
            percent: progress.total > 0
              ? Math.round((progress.completed / progress.total) * 100)
              : 0,
          })
        : translate(`rootRelocationProgress${progress.stage[0].toUpperCase()}${progress.stage.slice(1)}`);
  }
  if (elements.rootRelocationProgressBar) {
    if (progress.total > 0) {
      elements.rootRelocationProgressBar.max = progress.total;
      elements.rootRelocationProgressBar.value = progress.completed;
    } else {
      elements.rootRelocationProgressBar.removeAttribute("value");
    }
  }
  if (elements.rootRelocationProgressPath) {
    elements.rootRelocationProgressPath.textContent = progress.currentPath;
    elements.rootRelocationProgressPath.title = progress.currentPath;
  }
};
