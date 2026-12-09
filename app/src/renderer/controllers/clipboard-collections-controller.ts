import type { ClipboardCollection } from "../domain.js";
import { reorderClipboardCollections } from "../../shared/clipboard-order.js";
import { moveTrackToCollection } from "../../shared/clipboard-move.js";

export const CLIPBOARD_NEW_ID = "new";
export const CLIPBOARD_TOP_ID = "top";
export const CLIPBOARD_LEAST_ID = "least";
export const CLIPBOARD_AVAILABLE_ID = "available";
export const CLIPBOARD_UNSTYLED_ID = "unstyled";
export const CLIPBOARD_STYLE_REVIEW_ID = "style-review";

export const READ_ONLY_CLIPBOARD_COLLECTION_IDS = [
  CLIPBOARD_NEW_ID,
  CLIPBOARD_TOP_ID,
  CLIPBOARD_LEAST_ID,
  CLIPBOARD_AVAILABLE_ID,
  CLIPBOARD_UNSTYLED_ID,
  CLIPBOARD_STYLE_REVIEW_ID,
] as const;

const PINNED_COLLECTION_IDS = ["general", ...READ_ONLY_CLIPBOARD_COLLECTION_IDS];

export const isReadOnlyClipboardCollection = (id: string) =>
  (READ_ONLY_CLIPBOARD_COLLECTION_IDS as readonly string[]).includes(id);

export const isPinnedClipboardCollection = (id: string) =>
  (PINNED_COLLECTION_IDS as readonly string[]).includes(id);

export const ensureClipboardCollection = (
  collections: ClipboardCollection[],
  collection: { id: string; name: string; knownNames: readonly string[] },
  afterId?: string | null,
) => {
  const existing = collections.find((item) => item.id === collection.id);
  if (existing) {
    if (collection.knownNames.includes(existing.name)) existing.name = collection.name;
    return existing;
  }
  const created: ClipboardCollection = {
    id: collection.id,
    name: collection.name,
    trackIds: [],
    tandaIds: [],
  };
  const afterIndex = afterId
    ? collections.findIndex((item) => item.id === afterId)
    : -1;
  const insertIndex = afterId === null
    ? 0
    : afterIndex >= 0
      ? afterIndex + 1
      : collections.length;
  collections.splice(insertIndex, 0, created);
  return created;
};

export interface ClipboardCollectionsState {
  collections: ClipboardCollection[];
  activeId: string | null;
  includedIds: string[];
}

interface ClipboardCollectionsControllerOptions {
  tabs: HTMLElement | null;
  include: HTMLElement | null;
  getState: () => ClipboardCollectionsState;
  setState: (state: ClipboardCollectionsState) => void;
  styleReviewTrackCount: () => number;
  onActivate: (collectionId: string) => void;
  onChange: () => void;
  onPersist: () => void;
}

export const createClipboardCollectionsController = (
  options: ClipboardCollectionsControllerOptions,
) => {
  const commit = (state: ClipboardCollectionsState, renderContent = true) => {
    options.setState(state);
    options.onPersist();
    render();
    if (renderContent) options.onChange();
  };

  const render = () => {
    if (!options.tabs || !options.include) return;
    const state = options.getState();
    options.tabs.innerHTML = "";
    options.include.innerHTML = "";

    state.collections.forEach((collection) => {
      if (
        collection.id === CLIPBOARD_STYLE_REVIEW_ID &&
        options.styleReviewTrackCount() === 0
      ) return;

      const button = document.createElement("button");
      button.textContent = collection.name;
      button.classList.toggle("active", collection.id === state.activeId);
      button.dataset.collectionId = collection.id;
      button.draggable = !isPinnedClipboardCollection(collection.id);
      button.addEventListener("click", () => options.onActivate(collection.id));
      button.addEventListener("dragstart", (event) => {
        if (isPinnedClipboardCollection(collection.id) || !event.dataTransfer) return;
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("application/x-tanda-collection", collection.id);
        event.dataTransfer.setData("text/plain", collection.name);
      });
      button.addEventListener("dragover", (event) => {
        if (isReadOnlyClipboardCollection(collection.id)) return;
        if (
          event.dataTransfer?.types.includes("application/x-tanda-track") ||
          (collection.id !== "general" &&
            event.dataTransfer?.types.includes("application/x-tanda-collection"))
        ) event.preventDefault();
      });
      button.addEventListener("drop", (event) => {
        event.preventDefault();
        if (event.dataTransfer?.types.includes("application/x-tanda-track")) {
          if (isReadOnlyClipboardCollection(collection.id)) return;
          const payload = event.dataTransfer.getData("application/x-tanda-track") ?? "";
          let data: { trackId?: string; context?: string } = {};
          try {
            data = JSON.parse(payload) as typeof data;
          } catch {
            return;
          }
          if (!data.trackId || data.context !== "clipboard") return;
          commit({
            collections: moveTrackToCollection(
              state.collections,
              data.trackId,
              collection.id,
              [CLIPBOARD_NEW_ID],
            ),
            activeId: collection.id,
            includedIds: state.includedIds.filter((id) => id !== collection.id),
          });
          return;
        }
        if (isPinnedClipboardCollection(collection.id)) return;
        const fromId = event.dataTransfer?.getData("application/x-tanda-collection") ?? "";
        if (!fromId || fromId === collection.id) return;
        const collections = reorderClipboardCollections(
          state.collections,
          fromId,
          collection.id,
          [...PINNED_COLLECTION_IDS],
        );
        if (collections !== state.collections) {
          commit({ ...state, collections }, false);
        }
      });
      options.tabs!.appendChild(button);
    });

    state.collections.forEach((collection) => {
      if (collection.id === state.activeId) return;
      const label = document.createElement("label");
      label.className = "collection-chip";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = state.includedIds.includes(collection.id);
      checkbox.addEventListener("change", () => {
        const includedIds = checkbox.checked
          ? Array.from(new Set([...state.includedIds, collection.id]))
          : state.includedIds.filter((id) => id !== collection.id);
        commit({ ...state, includedIds });
      });
      const span = document.createElement("span");
      span.textContent = collection.name;
      label.append(checkbox, span);
      options.include!.appendChild(label);
    });
  };

  return { render };
};
