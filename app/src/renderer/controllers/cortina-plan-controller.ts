import type { PlaylistItem } from "../domain.js";
import { getCortinaRowIndices } from "../../shared/cortina-plan.js";

type TrackRow = import("../../shared/types").TrackRow;

interface CortinaPlanControllerDependencies {
  cortinaSets: string[];
  readonly cortinaTracksBySet: Map<string, TrackRow[]>;
  readonly getCortinaSet: () => string;
  readonly playlistCortinaSetSelect: HTMLSelectElement | null;
  readonly t: (key: string, params?: Record<string, string | number>) => string;
  readonly DEFAULT_CORTINA_SET_ID: string;
  readonly cortinaModalSet: HTMLSelectElement | null;
  readonly CORTINA_ANY_ID: string;
  readonly trackCache: Map<string, TrackRow>;
  cortinaQueue: TrackRow[];
  readonly shuffleTracks: (tracks: TrackRow[]) => TrackRow[];
  readonly lastCortinaId: string | null;
  cortinaPreviewSet: string | null;
  cortinaPreviewQueue: TrackRow[];
  readonly cortinaOverrideByIndex: Map<number, TrackRow[]>;
  readonly cortinaPlannedByIndex: Map<number, TrackRow>;
  readonly renderPlaylist: () => void;
  readonly playlistItems: (PlaylistItem | null)[];
  readonly playlistPlayback: { currentIndex: number; status: string; playedThroughIndex: number };
}

export const createCortinaPlanController = (deps: CortinaPlanControllerDependencies) => {
  const playlistCortinaSetSelect = deps.playlistCortinaSetSelect;
  const cortinaModalSet = deps.cortinaModalSet;
  const loadCortinaSets = async () => {
    if (!window.tanda) {
      return;
    }
    deps.cortinaSets = await window.tanda.listCortinaSets();
    deps.cortinaTracksBySet.clear();
    const setValue = deps.getCortinaSet();
    const options = ["", ...deps.cortinaSets];
    if (playlistCortinaSetSelect) {
      playlistCortinaSetSelect.innerHTML = "";
      options.forEach((name) => {
        const option = document.createElement("option");
        option.value = name;
        if (!name) {
          option.textContent = deps.t("cortinaNone");
        } else if (name === deps.DEFAULT_CORTINA_SET_ID) {
          option.textContent = deps.t("cortinaDefaultSet");
        } else {
          option.textContent = name;
        }
        playlistCortinaSetSelect.appendChild(option);
      });
      playlistCortinaSetSelect.value = setValue;
    }
    if (cortinaModalSet) {
      cortinaModalSet.innerHTML = "";
      const modalOptions = [deps.CORTINA_ANY_ID, ...deps.cortinaSets];
      modalOptions.forEach((name) => {
        const option = document.createElement("option");
        option.value = name;
        if (name === deps.CORTINA_ANY_ID) {
          option.textContent = deps.t("cortinaAny");
        } else if (name === deps.DEFAULT_CORTINA_SET_ID) {
          option.textContent = deps.t("cortinaDefaultSet");
        } else {
          option.textContent = name;
        }
        cortinaModalSet.appendChild(option);
      });
      cortinaModalSet.value = setValue || deps.CORTINA_ANY_ID;
    }
  };

  const loadCortinaTracks = async (setName: string) => {
    if (!window.tanda) {
      return [];
    }
    if (deps.cortinaTracksBySet.has(setName)) {
      return deps.cortinaTracksBySet.get(setName) ?? [];
    }
    const tracks = await window.tanda.listCortinas(setName);
    deps.cortinaTracksBySet.set(setName, tracks);
    tracks.forEach((track) => deps.trackCache.set(track.id, track));
    return tracks;
  };

  const resetCortinaQueue = async () => {
    const setName = deps.getCortinaSet();
    if (!setName) {
      deps.cortinaQueue = [];
      return;
    }
    const tracks = await loadCortinaTracks(setName);
    if (tracks.length === 0) {
      deps.cortinaQueue = [];
      return;
    }
    deps.cortinaQueue = deps.shuffleTracks(tracks);
    if (deps.lastCortinaId && deps.cortinaQueue.length > 1 && deps.cortinaQueue[0].id === deps.lastCortinaId) {
      deps.cortinaQueue.push(deps.cortinaQueue.shift()!);
    }
  };

  const resetCortinaPreviewQueue = async () => {
    const setName = deps.getCortinaSet();
    deps.cortinaPreviewSet = setName;
    if (!setName) {
      deps.cortinaPreviewQueue = [];
      return;
    }
    const tracks = await loadCortinaTracks(setName);
    if (tracks.length === 0) {
      deps.cortinaPreviewQueue = [];
      return;
    }
    deps.cortinaPreviewQueue = deps.shuffleTracks(tracks);
  };

  const resetCortinaPlans = () => {
    deps.cortinaOverrideByIndex.clear();
    deps.cortinaPlannedByIndex.clear();
    deps.cortinaPreviewQueue = [];
    deps.cortinaPreviewSet = null;
  };

  let cortinaPlanLoading = false;
  let cortinaPlanPromise: Promise<void> | null = null;
  const ensureCortinaPlans = async (indices: number[]) => {
    if (indices.length === 0) {
      return;
    }
    if (cortinaPlanLoading && cortinaPlanPromise) {
      await cortinaPlanPromise;
    }
    const setName = deps.getCortinaSet();
    if (!setName) {
      return;
    }
    cortinaPlanLoading = true;
    cortinaPlanPromise = (async () => {
      try {
        if (deps.cortinaPreviewSet !== setName) {
          deps.cortinaPlannedByIndex.clear();
          await resetCortinaPreviewQueue();
        }
        let assigned = false;
        for (const index of indices) {
          if (deps.cortinaPlannedByIndex.has(index) || deps.cortinaOverrideByIndex.has(index)) {
            continue;
          }
          if (deps.cortinaPreviewQueue.length === 0) {
            await resetCortinaPreviewQueue();
          }
          if (deps.cortinaOverrideByIndex.has(index)) continue;
          const next = deps.cortinaPreviewQueue.shift() ?? null;
          if (!next) {
            continue;
          }
          deps.cortinaPlannedByIndex.set(index, next);
          assigned = true;
        }
        if (assigned) {
          deps.renderPlaylist();
        }
      } finally {
        cortinaPlanLoading = false;
        cortinaPlanPromise = null;
      }
    })();
    await cortinaPlanPromise;
  };

  const getEditableCortinaAutofillIndices = () => getCortinaRowIndices(deps.playlistItems).filter(
    (index) => deps.playlistPlayback.status !== "playing" ||
      (index > deps.playlistPlayback.currentIndex && index > deps.playlistPlayback.playedThroughIndex),
  );

  return {
    loadCortinaSets,
    loadCortinaTracks,
    resetCortinaPlans,
    ensureCortinaPlans,
    resetCortinaQueue,
    getEditableCortinaAutofillIndices,
  };
};
