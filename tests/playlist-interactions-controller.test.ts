import { describe, expect, it, vi } from "vitest";
import { createPlaylistInteractionsController } from "../app/src/renderer/controllers/playlist-interactions-controller";

class FakeClickable {
  private listeners = new Map<string, (event: any) => void | Promise<void>>();

  addEventListener(type: string, listener: (event: any) => void | Promise<void>) {
    this.listeners.set(type, listener);
  }

  async dispatch(type: string, event: any) {
    await this.listeners.get(type)?.(event);
  }
}

const createBaseDeps = () => {
  const playlistPanel = new FakeClickable() as unknown as HTMLElement;
  const playlistListEl = new FakeClickable() as unknown as HTMLElement;
  const addTandaBtn = new FakeClickable() as unknown as HTMLElement;
  const generateTandaBtn = new FakeClickable() as unknown as HTMLElement;
  const playlistItems: any[] = [];

  return {
    playlistPanel,
    playlistListEl,
    addTandaBtn,
    generateTandaBtn,
    playlistItems,
    deps: {
      elements: {
        playlistPanel,
        playlistListEl,
        addTandaBtn,
        generateTandaBtn,
      },
      readers: {
        getHeadphoneAvailable: () => false,
        getTrackDataFromRow: () => null,
        getTrackFromCache: () => null,
        getTrackById: () => null,
        resolveTandaForSearch: () => null,
        resolvePlaylistRowIndex: () => 0,
        resolveSearchStylesForPlaylistIndex: () => undefined,
        isCortinaIndexEditable: () => true,
        isPlaylistIndexLocked: () => false,
        isCurrentPlaylistIndex: () => false,
        isPlaylistTandaSlotLocked: () => false,
        getPlaylistTargetIndex: () => null,
        getPlaylistTrackTargetIndex: () => null,
        getPlaylistItems: () => playlistItems,
        getPlaylistOpenTandaIndex: () => null,
        getRuleForSlot: () => null,
        getPlaylistStyleMap: () => ({}),
        getSelectedTandaId: () => null,
        getSelectedClipboardTandaId: () => null,
        getSelectedClipboardTrackId: () => null,
        getClipboardTandas: () => [],
        getClipboardTracks: () => [],
        getActiveCollection: () => null,
        getAppMode: () => "prep",
        isMainPlaying: () => false,
        shouldStartPlaylistFromClick: () => true,
        resolveTandaDraft: () => null,
      },
      actions: {
        handleDropToPlaylist: () => {},
        createEmptyTanda: () => ({ id: "draft-1" }),
        appendTandaDraft: (draft: any) => draft,
        generateDesignerTanda: async () => {},
        setActiveTanda: () => {},
        openCortinaModal: () => {},
        toggleTandaRow: () => {},
        closeDetailMenus: () => {},
        closeRowMenus: () => {},
        openTrackEditor: () => {},
        playOnChannel: async () => true,
        runSearchForTanda: () => {},
        runSearchForTrack: () => {},
        runFindTandasForTrack: async () => {},
        confirmPlaylistTandaRemoval: async () => "remove" as const,
        toggleRowMenu: () => {},
        clearPlaylistTarget: () => {},
        retainPlaylistTargetAtIndex: () => 0,
        retainPlaylistTrackTargetAtIndex: () => 0,
        applyPlaylistTargetStyles: () => {},
        setPlaylistTargetIndex: () => {},
        setCenterPlaylistTargetOnNextRender: () => {},
        renderPlaylist: () => {},
        setStatusPlaylistLocked: () => {},
        confirmLiveTandaEdit: async () => false,
        setStatusPlaylistSwapInvalid: () => {},
        setStatusClipboardReadonlyRemove: () => {},
        setStatusCortinaLocked: () => {},
        markPlaylistPulse: () => {},
        validateTandaForSlot: () => ({ reason: null }),
        confirmPlaylistCountOverride: () => {},
        confirmPlaylistStyleOverride: () => {},
        setPlaylistItem: (index: number, item: any) => {
          playlistItems[index] = item;
        },
        setPlaylistOpenTandaIndex: () => {},
        ensurePlaylistEditableTanda: () => null,
        createPlaceholderTanda: (tandaId: string) => ({ id: tandaId }),
        openTandaInDesigner: () => {},
        addTandaToActiveCollection: () => true,
        addTrackToActiveCollection: () => true,
        normalizePlaylist: () => {},
        renderClipboard: () => {},
        setSelectedStylesFromRule: () => {},
        createPlaylistTandaForSlot: (index: number) => ({ id: `slot-${index}`, trackSlots: [], styles: [] }),
        ensureTandaDraft: () => {},
        startPlaylistFrom: () => {},
        setSelectedClipboardTandaId: () => {},
        setSelectedClipboardTrackId: () => {},
        saveClipboardCollections: () => {},
        placeTandaInPlaylistSlot: () => true,
        playTrackForMode: async () => {},
        refreshPlaylistTandaStyles: () => {},
        setTrackInCache: () => {},
        updateHeadphoneButtonIndicators: () => {},
        getSequenceLabel: () => "rule",
        getTandaSequenceLabel: () => "tanda",
      },
    },
  };
};

describe("playlist interactions controller", () => {
  it("creates and activates a new tanda from the add button", async () => {
    const appendTandaDraft = vi.fn((draft) => draft);
    const setActiveTanda = vi.fn();
    const { addTandaBtn, deps } = createBaseDeps();
    deps.actions.appendTandaDraft = appendTandaDraft;
    deps.actions.setActiveTanda = setActiveTanda;

    const controller = createPlaylistInteractionsController(deps as any);
    controller.initialize();
    await (addTandaBtn as unknown as FakeClickable).dispatch("click", {});

    expect(appendTandaDraft).toHaveBeenCalledWith({ id: "draft-1" });
    expect(setActiveTanda).toHaveBeenCalledWith("draft-1");
  });

  it("generates and replaces the active designer tanda from the generate button", async () => {
    const generateDesignerTanda = vi.fn(async () => {});
    const { generateTandaBtn, deps } = createBaseDeps();
    deps.actions.generateDesignerTanda = generateDesignerTanda;

    const controller = createPlaylistInteractionsController(deps as any);
    controller.initialize();
    await (generateTandaBtn as unknown as FakeClickable).dispatch("click", {});

    expect(generateDesignerTanda).toHaveBeenCalledOnce();
  });

  it("starts playlist playback immediately from a prep-mode tanda detail click", async () => {
    const startPlaylistFrom = vi.fn();
    const { playlistListEl, deps } = createBaseDeps();
    deps.actions.startPlaylistFrom = startPlaylistFrom;
    deps.readers.getPlaylistItems = () => [{ kind: "tanda", tandaId: "tg1" }];
    const row = {
      dataset: { index: "0", tandaId: "tg1" },
      classList: { contains: () => false },
      closest: () => null,
    } as unknown as HTMLElement;
    const detailLine = {
      dataset: { trackId: "track-2", slotIndex: "1" },
      classList: { contains: () => false, add: () => {}, remove: () => {} },
    } as unknown as HTMLElement;
    const target = {
      closest: (selector: string) => {
        if (selector === ".list-row") {
          return row;
        }
        if (selector === "#playlist-tanda-editor") {
          return null;
        }
        if (selector === ".tanda-detail-line") {
          return detailLine;
        }
        if (selector === "button[data-action]") {
          return null;
        }
        if (selector === ".tanda-summary") {
          return null;
        }
        return null;
      },
      classList: { contains: () => false },
    };

    const controller = createPlaylistInteractionsController(deps as any);
    controller.initialize();
    await (playlistListEl as unknown as FakeClickable).dispatch("click", { target });

    expect(startPlaylistFrom).toHaveBeenCalledWith(0, "track-2");
  });

  it("opens the current live tanda for editing only after confirmation", async () => {
    const { playlistListEl, playlistItems, deps } = createBaseDeps();
    playlistItems[0] = { kind: "tanda", tandaId: "tg1" };
    const tanda = { id: "tg1", trackSlots: ["a", "b", "c"], styles: ["Tango"] } as any;
    deps.readers.isPlaylistIndexLocked = () => true;
    deps.readers.isCurrentPlaylistIndex = () => true;
    deps.actions.confirmLiveTandaEdit = vi.fn(async () => true);
    deps.actions.ensurePlaylistEditableTanda = vi.fn(() => tanda);
    deps.actions.openTandaInDesigner = vi.fn();
    const row = {
      dataset: { index: "0", tandaId: "tg1" },
      classList: { contains: () => false },
      closest: () => null,
    } as unknown as HTMLElement;
    const target = {
      closest: (selector: string) => {
        if (selector === ".list-row") return row;
        if (selector === "#playlist-tanda-editor") return null;
        if (selector === "button[data-action]") return { dataset: { action: "tanda-edit" } };
        return null;
      },
      classList: { contains: () => false },
    };

    const controller = createPlaylistInteractionsController(deps as any);
    controller.initialize();
    await (playlistListEl as unknown as FakeClickable).dispatch("click", { target });

    expect(deps.actions.confirmLiveTandaEdit).toHaveBeenCalledOnce();
    expect(deps.actions.openTandaInDesigner).toHaveBeenCalledWith("tg1", tanda, "playlist-tab");
  });

  it("finds tandas from an expanded playlist track without starting playback", async () => {
    const track = { id: "track-2", full_path: "/music/track-2.mp3" } as any;
    const runFindTandasForTrack = vi.fn(async () => {});
    const startPlaylistFrom = vi.fn();
    const { playlistListEl, deps } = createBaseDeps();
    deps.readers.getPlaylistItems = () => [{ kind: "tanda", tandaId: "tg1" }];
    deps.readers.getTrackFromCache = () => track;
    deps.actions.runFindTandasForTrack = runFindTandasForTrack;
    deps.actions.startPlaylistFrom = startPlaylistFrom;
    const row = {
      dataset: { index: "0", tandaId: "tg1" },
      classList: { contains: () => false },
      closest: () => null,
    } as unknown as HTMLElement;
    const detailLine = {
      dataset: { trackId: "track-2", slotIndex: "1" },
      classList: { contains: () => false, add: () => {}, remove: () => {} },
    } as unknown as HTMLElement;
    const target = {
      closest: (selector: string) => {
        if (selector === ".list-row") return row;
        if (selector === "#playlist-tanda-editor") return null;
        if (selector === ".tanda-detail-line") return detailLine;
        if (selector === "button[data-action]") return { dataset: { action: "find-track-tandas" } };
        if (selector === ".tanda-summary") return null;
        return null;
      },
      classList: { contains: () => false },
    };

    const controller = createPlaylistInteractionsController(deps as any);
    controller.initialize();
    await (playlistListEl as unknown as FakeClickable).dispatch("click", { target });

    expect(runFindTandasForTrack).toHaveBeenCalledWith(track);
    expect(startPlaylistFrom).not.toHaveBeenCalled();
  });

  it("starts playlist playback from a live-idle playlist track click instead of one-off playback", async () => {
    const startPlaylistFrom = vi.fn();
    const playTrackForMode = vi.fn(async () => true);
    const { playlistListEl, deps } = createBaseDeps();
    deps.readers.getAppMode = () => "live";
    deps.readers.isMainPlaying = () => false;
    deps.actions.startPlaylistFrom = startPlaylistFrom;
    deps.actions.playTrackForMode = playTrackForMode;
    deps.readers.getPlaylistItems = () => [{ kind: "tanda", tandaId: "tg1" }];
    const row = {
      dataset: { index: "0", tandaId: "tg1" },
      classList: { contains: () => false },
      closest: () => null,
    } as unknown as HTMLElement;
    const detailLine = {
      dataset: { trackId: "track-2", slotIndex: "1" },
      classList: { contains: () => false, add: () => {}, remove: () => {} },
    } as unknown as HTMLElement;
    const target = {
      closest: (selector: string) => {
        if (selector === ".list-row") {
          return row;
        }
        if (selector === "#playlist-tanda-editor") {
          return null;
        }
        if (selector === ".tanda-detail-line") {
          return detailLine;
        }
        if (selector === "button[data-action]") {
          return null;
        }
        if (selector === ".tanda-summary") {
          return null;
        }
        return null;
      },
      classList: { contains: () => false },
    };

    const controller = createPlaylistInteractionsController(deps as any);
    controller.initialize();
    await (playlistListEl as unknown as FakeClickable).dispatch("click", { target });

    expect(startPlaylistFrom).toHaveBeenCalledWith(0, "track-2");
    expect(playTrackForMode).not.toHaveBeenCalled();
  });

  it("toggles a tanda row from summary click without starting playback", async () => {
    const startPlaylistFrom = vi.fn();
    const toggleTandaRow = vi.fn();
    const { playlistListEl, deps } = createBaseDeps();
    deps.readers.getAppMode = () => "live";
    deps.readers.isMainPlaying = () => false;
    deps.actions.startPlaylistFrom = startPlaylistFrom;
    deps.actions.toggleTandaRow = toggleTandaRow;
    deps.readers.getPlaylistItems = () => [{ kind: "tanda", tandaId: "tg1" }];
    const row = {
      dataset: { index: "0", tandaId: "tg1" },
      classList: { contains: () => false },
      closest: () => null,
    } as unknown as HTMLElement;
    const target = {
      closest: (selector: string) => {
        if (selector === ".list-row") {
          return row;
        }
        if (selector === "#playlist-tanda-editor") {
          return null;
        }
        if (selector === ".tanda-summary") {
          return {} as HTMLElement;
        }
        if (selector === ".tanda-detail-line" || selector === "button[data-action]") {
          return null;
        }
        return null;
      },
      classList: { contains: () => false },
    };

    const controller = createPlaylistInteractionsController(deps as any);
    controller.initialize();
    await (playlistListEl as unknown as FakeClickable).dispatch("click", { target });

    expect(startPlaylistFrom).not.toHaveBeenCalled();
    expect(toggleTandaRow).toHaveBeenCalledWith(row);
  });

  it("marks a playlist target and requests rerender", async () => {
    const applyPlaylistTargetStyles = vi.fn();
    const setCenterPlaylistTargetOnNextRender = vi.fn();
    const renderPlaylist = vi.fn();
    const closeRowMenus = vi.fn();
    const { playlistListEl, deps } = createBaseDeps();
    deps.actions.applyPlaylistTargetStyles = applyPlaylistTargetStyles;
    deps.actions.setCenterPlaylistTargetOnNextRender = setCenterPlaylistTargetOnNextRender;
    deps.actions.renderPlaylist = renderPlaylist;
    deps.actions.closeRowMenus = closeRowMenus;
    const row = {
      dataset: { index: "3" },
      classList: { contains: () => false },
      closest: () => null,
    } as unknown as HTMLElement;
    const actionButton = { dataset: { action: "mark-playlist-target" } };
    const target = {
      closest: (selector: string) => {
        if (selector === ".list-row") {
          return row;
        }
        if (selector === "#playlist-tanda-editor") {
          return null;
        }
        if (selector === "button[data-action]") {
          return actionButton;
        }
        if (selector === ".tanda-summary") {
          return null;
        }
        return null;
      },
      classList: { contains: () => false },
    };

    const controller = createPlaylistInteractionsController(deps as any);
    controller.initialize();
    await (playlistListEl as unknown as FakeClickable).dispatch("click", { target });

    expect(applyPlaylistTargetStyles).toHaveBeenCalledWith(0);
    expect(setCenterPlaylistTargetOnNextRender).toHaveBeenCalledWith(true);
    expect(renderPlaylist).toHaveBeenCalled();
    expect(closeRowMenus).toHaveBeenCalled();
  });

  it("copies a playlist tanda to the clipboard without clearing its slot", async () => {
    const { playlistListEl, playlistItems, deps } = createBaseDeps();
    playlistItems[0] = { kind: "tanda", tandaId: "tg1" };
    const addTandaToActiveCollection = vi.fn(() => true);
    const setPlaylistItem = vi.fn();
    const normalizePlaylist = vi.fn();
    const renderPlaylist = vi.fn();
    const renderClipboard = vi.fn();
    deps.actions.addTandaToActiveCollection = addTandaToActiveCollection;
    deps.actions.setPlaylistItem = setPlaylistItem;
    deps.actions.normalizePlaylist = normalizePlaylist;
    deps.actions.renderPlaylist = renderPlaylist;
    deps.actions.renderClipboard = renderClipboard;
    const row = {
      dataset: { index: "0", tandaId: "tg1" },
      classList: { contains: () => false },
      closest: () => null,
    } as unknown as HTMLElement;
    const actionButton = { dataset: { action: "send-playlist-tanda" } };
    const target = {
      closest: (selector: string) => {
        if (selector === ".list-row") return row;
        if (selector === "button[data-action]") return actionButton;
        return null;
      },
      classList: { contains: () => false },
    };

    const controller = createPlaylistInteractionsController(deps as any);
    controller.initialize();
    await (playlistListEl as unknown as FakeClickable).dispatch("click", { target });

    expect(addTandaToActiveCollection).toHaveBeenCalledWith("tg1");
    expect(renderClipboard).toHaveBeenCalledOnce();
    expect(setPlaylistItem).not.toHaveBeenCalled();
    expect(normalizePlaylist).not.toHaveBeenCalled();
    expect(renderPlaylist).not.toHaveBeenCalled();
    expect(playlistItems[0]).toEqual({ kind: "tanda", tandaId: "tg1" });
  });

  it("removes a playlist tanda without copying it to the clipboard", async () => {
    const { playlistListEl, playlistItems, deps } = createBaseDeps();
    playlistItems[0] = { kind: "tanda", tandaId: "tg1" };
    const addTandaToActiveCollection = vi.fn(() => true);
    const normalizePlaylist = vi.fn();
    const renderPlaylist = vi.fn();
    const renderClipboard = vi.fn();
    deps.actions.addTandaToActiveCollection = addTandaToActiveCollection;
    deps.actions.normalizePlaylist = normalizePlaylist;
    deps.actions.renderPlaylist = renderPlaylist;
    deps.actions.renderClipboard = renderClipboard;
    const row = {
      dataset: { index: "0", tandaId: "tg1" },
      classList: { contains: () => false },
      closest: () => null,
    } as unknown as HTMLElement;
    const actionButton = { dataset: { action: "remove-playlist-tanda" } };
    const target = {
      closest: (selector: string) => {
        if (selector === ".list-row") return row;
        if (selector === "button[data-action]") return actionButton;
        return null;
      },
      classList: { contains: () => false },
    };

    const controller = createPlaylistInteractionsController(deps as any);
    controller.initialize();
    await (playlistListEl as unknown as FakeClickable).dispatch("click", { target });

    expect(playlistItems[0]).toBeNull();
    expect(normalizePlaylist).toHaveBeenCalledOnce();
    expect(renderPlaylist).toHaveBeenCalledOnce();
    expect(addTandaToActiveCollection).not.toHaveBeenCalled();
    expect(renderClipboard).not.toHaveBeenCalled();
  });

  it("can send a playlist tanda to the clipboard before removing it", async () => {
    const { playlistListEl, playlistItems, deps } = createBaseDeps();
    playlistItems[0] = { kind: "tanda", tandaId: "tg1" };
    const addTandaToActiveCollection = vi.fn(() => true);
    const renderClipboard = vi.fn();
    deps.actions.confirmPlaylistTandaRemoval = async () => "clipboard";
    deps.actions.addTandaToActiveCollection = addTandaToActiveCollection;
    deps.actions.renderClipboard = renderClipboard;
    const row = { dataset: { index: "0", tandaId: "tg1" }, classList: { contains: () => false },
      closest: () => null } as unknown as HTMLElement;
    const target = { closest: (selector: string) => selector === ".list-row" ? row
      : selector === "button[data-action]" ? { dataset: { action: "remove-playlist-tanda" } } : null,
      classList: { contains: () => false } };

    const controller = createPlaylistInteractionsController(deps as any);
    controller.initialize();
    await (playlistListEl as unknown as FakeClickable).dispatch("click", { target });

    expect(addTandaToActiveCollection).toHaveBeenCalledWith("tg1");
    expect(renderClipboard).toHaveBeenCalledOnce();
    expect(playlistItems[0]).toBeNull();
  });

  it("leaves a playlist tanda unchanged when removal is cancelled", async () => {
    const { playlistListEl, playlistItems, deps } = createBaseDeps();
    playlistItems[0] = { kind: "tanda", tandaId: "tg1" };
    const setPlaylistItem = vi.fn();
    deps.actions.confirmPlaylistTandaRemoval = async () => null;
    deps.actions.setPlaylistItem = setPlaylistItem;
    const row = { dataset: { index: "0", tandaId: "tg1" }, classList: { contains: () => false },
      closest: () => null } as unknown as HTMLElement;
    const target = { closest: (selector: string) => selector === ".list-row" ? row
      : selector === "button[data-action]" ? { dataset: { action: "remove-playlist-tanda" } } : null,
      classList: { contains: () => false } };

    const controller = createPlaylistInteractionsController(deps as any);
    controller.initialize();
    await (playlistListEl as unknown as FakeClickable).dispatch("click", { target });

    expect(setPlaylistItem).not.toHaveBeenCalled();
    expect(playlistItems[0]).toEqual({ kind: "tanda", tandaId: "tg1" });
  });
});
