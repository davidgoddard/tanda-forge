export type RightPanelTab = "playlist-tab" | "tanda-designer-tab";
export type SearchTab = "search-tracks" | "search-tandas";
export type OutputMode = "prep" | "live" | "edit";

export type SearchState<TItem = unknown> = {
  items: TItem[];
  total: number;
  offsetStart: number;
  sortBy: string;
  sortDir: "asc" | "desc";
  isLoading: boolean;
  sortMode: "auto" | "manual";
  lastQuery: string;
};

export type RendererUiState<TItem = unknown> = {
  appMode: OutputMode;
  activeRightTab: RightPanelTab;
  activeSearchTab: SearchTab;
  playlistFilterText: string;
  clipboardFilterText: string;
  search: SearchState<TItem>;
};

export type RendererUiAction<TItem = unknown> =
  | { type: "set_app_mode"; appMode: OutputMode }
  | { type: "set_right_tab"; tab: RightPanelTab }
  | { type: "set_search_tab"; tab: SearchTab }
  | { type: "set_playlist_filter"; value: string }
  | { type: "set_clipboard_filter"; value: string }
  | { type: "set_search"; search: SearchState<TItem> }
  | { type: "patch_search"; patch: Partial<SearchState<TItem>> };

export const reduceRendererUiState = <TItem>(
  state: RendererUiState<TItem>,
  action: RendererUiAction<TItem>,
): RendererUiState<TItem> => {
  switch (action.type) {
    case "set_app_mode":
      return { ...state, appMode: action.appMode };
    case "set_right_tab":
      return { ...state, activeRightTab: action.tab };
    case "set_search_tab":
      return { ...state, activeSearchTab: action.tab };
    case "set_playlist_filter":
      return { ...state, playlistFilterText: action.value };
    case "set_clipboard_filter":
      return { ...state, clipboardFilterText: action.value };
    case "set_search":
      return { ...state, search: action.search };
    case "patch_search":
      return { ...state, search: { ...state.search, ...action.patch } };
    default: {
      const unknownAction: never = action;
      return unknownAction;
    }
  }
};

export const createRendererUiStore = <TItem>(initial: RendererUiState<TItem>) => {
  let current = initial;
  const listeners = new Set<(nextState: RendererUiState<TItem>) => void>();

  return {
    getState: () => current,
    dispatch: (action: RendererUiAction<TItem>) => {
      const next = reduceRendererUiState(current, action);
      if (next === current) {
        return current;
      }
      current = next;
      listeners.forEach((listener) => listener(current));
      return current;
    },
    subscribe: (listener: (nextState: RendererUiState<TItem>) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
};
