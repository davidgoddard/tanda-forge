import { READ_ONLY_CLIPBOARD_COLLECTION_IDS } from "../controllers/clipboard-collections-controller.js";
import type { ClipboardCollection } from "../domain.js";
import { composeStyleLabel,splitStyleLabel,type StyleFamily } from "../../shared/style-families.js";
import { moveTandaToCollection,moveTrackToCollection } from "../../shared/clipboard-move.js";

type TrackRow = import("../../shared/types").TrackRow;

interface RendererRowMenusDependencies {
  openRowMenuId: string | null;
  styleVariantMenuEl: HTMLDivElement | null;
  collectionTargetMenuEl: HTMLDivElement | null;
  selectedStyles: string[];
  readonly loadStyles: () => Promise<void>;
  readonly refreshSearch: () => Promise<void>;
  readonly renderClipboard: () => Promise<void>;
  clipboardCollections: ClipboardCollection[];
  readonly isPinnedCollectionId: (id: string) => boolean;
  readonly getActiveCollection: () => ClipboardCollection;
  readonly isReadOnlyCollectionId: (id: string) => boolean;
  readonly resolveTrackById: (trackId: string) => TrackRow | null;
  readonly addTrackToCollection: (collectionId: string, track: TrackRow) => void;
  activeClipboardCollectionId: string | null;
  includedClipboardCollectionIds: string[];
  selectedClipboardTrackId: string | null;
  selectedClipboardTandaId: string | null;
  readonly saveClipboardCollections: () => void;
  readonly renderClipboardCollections: () => void;
  readonly addTandaToCollection: (collectionId: string, tandaId: string) => void;
}

export const createRendererRowMenus = (deps: RendererRowMenusDependencies) => {
  const closeRowMenus = () => {
    if (deps.openRowMenuId) {
      const row = document.querySelector<HTMLElement>(
        `.list-row[data-menu-id="${deps.openRowMenuId}"]`,
      );
      if (row) {
        row.classList.remove("menu-open");
        row.dataset.menuOpen = "0";
        deps.openRowMenuId = null;
        return;
      }
    }
    const openRow = document.querySelector<HTMLElement>(".list-row.menu-open");
    if (openRow) {
      openRow.classList.remove("menu-open");
      openRow.dataset.menuOpen = "0";
    }
    deps.openRowMenuId = null;
  };

  const closeDetailMenus = () => {
    const line = document.querySelector<HTMLElement>(
      ".tanda-detail-line.detail-menu-open",
    );
    if (line) {
      line.classList.remove("detail-menu-open");
    }
    document
      .querySelector<HTMLElement>(".tanda-track-row.track-menu-open")
      ?.classList.remove("track-menu-open");
  };

  const closeStyleVariantMenu = () => {
    if (!deps.styleVariantMenuEl) {
      return;
    }
    deps.styleVariantMenuEl.remove();
    deps.styleVariantMenuEl = null;
  };

  const closeCollectionTargetMenu = () => {
    if (!deps.collectionTargetMenuEl) {
      return;
    }
    deps.collectionTargetMenuEl.remove();
    deps.collectionTargetMenuEl = null;
  };

  const openStyleVariantMenu = (
    x: number,
    y: number,
    baseStyle: string,
    family: StyleFamily,
  ) => {
    closeStyleVariantMenu();
    const applyVariantSelection = (variant: string) => {
      const styleValue = composeStyleLabel(baseStyle, variant);
      if (!styleValue) {
        return;
      }
      deps.selectedStyles = [
        ...deps.selectedStyles.filter((value) => {
          const parts = splitStyleLabel(value);
          return parts.base !== baseStyle && value !== baseStyle;
        }),
        styleValue,
      ];
      closeStyleVariantMenu();
      void deps.loadStyles().then(() => {
        void deps.refreshSearch();
        deps.renderClipboard();
      });
    };
    const menu = document.createElement("div");
    menu.className = "style-variant-menu";
    menu.setAttribute("role", "menu");
    family.variants.forEach((variant) => {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "style-variant-menu-item";
      item.setAttribute("role", "menuitem");
      item.textContent = variant;
      let applied = false;
      const applyOnce = () => {
        if (applied) {
          return;
        }
        applied = true;
        applyVariantSelection(variant);
      };
      item.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        event.stopPropagation();
        applyOnce();
      });
      item.addEventListener("pointerup", (event) => {
        event.preventDefault();
        event.stopPropagation();
        applyOnce();
      });
      item.addEventListener("mouseup", (event) => {
        event.preventDefault();
        event.stopPropagation();
        applyOnce();
      });
      item.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        applyOnce();
      });
      menu.appendChild(item);
    });
    document.body.appendChild(menu);
    const { innerWidth, innerHeight } = window;
    const rect = menu.getBoundingClientRect();
    const left = Math.min(x, Math.max(8, innerWidth - rect.width - 8));
    const top = Math.min(y, Math.max(8, innerHeight - rect.height - 8));
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
    deps.styleVariantMenuEl = menu;
  };

  const openTandaStyleVariantMenu = (
    x: number,
    y: number,
    baseStyle: string,
    family: StyleFamily,
    onSelectVariant: (styleValue: string) => void,
  ) => {
    closeStyleVariantMenu();
    const menu = document.createElement("div");
    menu.className = "style-variant-menu";
    menu.setAttribute("role", "menu");
    family.variants.forEach((variant) => {
      const styleValue = composeStyleLabel(baseStyle, variant);
      if (!styleValue) {
        return;
      }
      const item = document.createElement("button");
      item.type = "button";
      item.className = "style-variant-menu-item";
      item.setAttribute("role", "menuitem");
      item.textContent = variant;
      item.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        closeStyleVariantMenu();
        // Keep the menu mounted through pointerup/click. Removing it during
        // pointerdown can retarget the rest of the gesture to the playlist below,
        // closing a playlist-hosted tanda editor.
        window.setTimeout(() => onSelectVariant(styleValue), 0);
      });
      menu.appendChild(item);
    });
    if (menu.childElementCount === 0) {
      return;
    }
    document.body.appendChild(menu);
    const { innerWidth, innerHeight } = window;
    const rect = menu.getBoundingClientRect();
    const left = Math.min(x, Math.max(8, innerWidth - rect.width - 8));
    const top = Math.min(y, Math.max(8, innerHeight - rect.height - 8));
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
    deps.styleVariantMenuEl = menu;
  };

  const getClipboardMoveTargets = (excludeCollectionId: string | null = null) => {
    const general = deps.clipboardCollections.find((collection) => collection.id === "general");
    const custom = deps.clipboardCollections.filter(
      (collection) => !deps.isPinnedCollectionId(collection.id),
    );
    return [general, ...custom].filter((collection) =>
      Boolean(collection && collection.id !== excludeCollectionId),
    ) as ClipboardCollection[];
  };

  const moveTrackBetweenClipboardCollections = (
    trackId: string,
    targetCollectionId: string,
  ) => {
    const activeCollection = deps.getActiveCollection();
    if (activeCollection && deps.isReadOnlyCollectionId(activeCollection.id)) {
      const track = deps.resolveTrackById(trackId);
      if (!track) {
        return;
      }
      deps.addTrackToCollection(targetCollectionId, track);
      deps.activeClipboardCollectionId = targetCollectionId;
      deps.includedClipboardCollectionIds = deps.includedClipboardCollectionIds.filter(
        (id) => id !== targetCollectionId,
      );
      deps.selectedClipboardTrackId = trackId;
      deps.selectedClipboardTandaId = null;
      deps.saveClipboardCollections();
      deps.renderClipboardCollections();
      deps.renderClipboard();
      return;
    }
    deps.clipboardCollections = moveTrackToCollection(
      deps.clipboardCollections,
      trackId,
      targetCollectionId,
      [...READ_ONLY_CLIPBOARD_COLLECTION_IDS],
    );
    deps.activeClipboardCollectionId = targetCollectionId;
    deps.includedClipboardCollectionIds = deps.includedClipboardCollectionIds.filter(
      (id) => id !== targetCollectionId,
    );
    deps.selectedClipboardTrackId = trackId;
    deps.selectedClipboardTandaId = null;
    deps.saveClipboardCollections();
    deps.renderClipboardCollections();
    deps.renderClipboard();
  };

  const moveTandaBetweenClipboardCollections = (
    tandaId: string,
    targetCollectionId: string,
  ) => {
    const activeCollection = deps.getActiveCollection();
    if (activeCollection && deps.isReadOnlyCollectionId(activeCollection.id)) {
      deps.addTandaToCollection(targetCollectionId, tandaId);
      deps.activeClipboardCollectionId = targetCollectionId;
      deps.includedClipboardCollectionIds = deps.includedClipboardCollectionIds.filter(
        (id) => id !== targetCollectionId,
      );
      deps.selectedClipboardTandaId = tandaId;
      deps.selectedClipboardTrackId = null;
      deps.saveClipboardCollections();
      deps.renderClipboardCollections();
      deps.renderClipboard();
      return;
    }
    deps.clipboardCollections = moveTandaToCollection(
      deps.clipboardCollections,
      tandaId,
      targetCollectionId,
      [...READ_ONLY_CLIPBOARD_COLLECTION_IDS],
    );
    deps.activeClipboardCollectionId = targetCollectionId;
    deps.includedClipboardCollectionIds = deps.includedClipboardCollectionIds.filter(
      (id) => id !== targetCollectionId,
    );
    deps.selectedClipboardTandaId = tandaId;
    deps.selectedClipboardTrackId = null;
    deps.saveClipboardCollections();
    deps.renderClipboardCollections();
    deps.renderClipboard();
  };

  const openTrackMoveTargetMenu = (
    x: number,
    y: number,
    trackId: string,
    targets: ClipboardCollection[],
  ) => {
    closeCollectionTargetMenu();
    const menu = document.createElement("div");
    menu.className = "style-variant-menu";
    menu.setAttribute("role", "menu");
    targets.forEach((collection) => {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "style-variant-menu-item";
      item.setAttribute("role", "menuitem");
      item.textContent = collection.name;
      item.addEventListener("click", () => {
        moveTrackBetweenClipboardCollections(trackId, collection.id);
        closeCollectionTargetMenu();
      });
      menu.appendChild(item);
    });
    document.body.appendChild(menu);
    const { innerWidth, innerHeight } = window;
    const rect = menu.getBoundingClientRect();
    const left = Math.min(x, Math.max(8, innerWidth - rect.width - 8));
    const top = Math.min(y, Math.max(8, innerHeight - rect.height - 8));
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
    deps.collectionTargetMenuEl = menu;
  };

  const openTandaMoveTargetMenu = (
    x: number,
    y: number,
    tandaId: string,
    targets: ClipboardCollection[],
  ) => {
    closeCollectionTargetMenu();
    const menu = document.createElement("div");
    menu.className = "style-variant-menu";
    menu.setAttribute("role", "menu");
    targets.forEach((collection) => {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "style-variant-menu-item";
      item.setAttribute("role", "menuitem");
      item.textContent = collection.name;
      item.addEventListener("click", () => {
        moveTandaBetweenClipboardCollections(tandaId, collection.id);
        closeCollectionTargetMenu();
      });
      menu.appendChild(item);
    });
    document.body.appendChild(menu);
    const { innerWidth, innerHeight } = window;
    const rect = menu.getBoundingClientRect();
    const left = Math.min(x, Math.max(8, innerWidth - rect.width - 8));
    const top = Math.min(y, Math.max(8, innerHeight - rect.height - 8));
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
    deps.collectionTargetMenuEl = menu;
  };

  const toggleRowMenu = (row: HTMLElement) => {
    const menuId = row.dataset.menuId;
    if (!menuId) {
      return;
    }
    if (deps.openRowMenuId === menuId && row.classList.contains("menu-open")) {
      row.classList.remove("menu-open");
      row.dataset.menuOpen = "0";
      deps.openRowMenuId = null;
      return;
    }
    closeDetailMenus();
    closeRowMenus();
    row.classList.add("menu-open");
    row.dataset.menuOpen = "1";
    deps.openRowMenuId = menuId;
  };

  return {
    closeDetailMenus,
    closeRowMenus,
    openTandaStyleVariantMenu,
    closeStyleVariantMenu,
    openStyleVariantMenu,
    getClipboardMoveTargets,
    toggleRowMenu,
    moveTrackBetweenClipboardCollections,
    moveTandaBetweenClipboardCollections,
    openTrackMoveTargetMenu,
    openTandaMoveTargetMenu,
    closeCollectionTargetMenu,
  };
};
