import type { TrackEditorDraft } from "../modules/track-editor-view.js";
import { normalizeStyleName } from "../../shared/tanda-utils.js";
import { buildFamilyStyleIndex,deriveFamiliesFromStyles,expandStyleFilters,formatStylePillLabel,mergeFamilyVariantsFromStyles,parseStyleFamilies,serializeStyleFamilies,splitStyleLabel,styleFamilyMapFromFamilies,type StyleFamily } from "../../shared/style-families.js";
import { type LanguageKey } from "../i18n.js";

type TrackRow = import("../../shared/types").TrackRow;

interface StylesCatalogControllerDependencies {
  readonly t: (key: string, params?: Record<string, string | number>) => string;
  readonly DEFAULT_STYLE_NAMES_KEY: string;
  readonly DEFAULT_STYLE_LANG_KEY: string;
  readonly getLanguage: () => LanguageKey;
  readonly styleOptions: HTMLDivElement | null;
  availableStyles: string[];
  styleDefinitions: { name: string; aliases: string[]; }[];
  styleFamilies: StyleFamily[];
  readonly getStyleFamilies: () => StyleFamily[];
  readonly STYLE_FAMILIES_KEY: string;
  readonly DEFAULT_STYLE_FAMILIES: string;
  familyStyleIndex: Map<string, string[]>;
  readonly closeStyleVariantMenu: () => void;
  selectedStyles: string[];
  readonly refreshSearch: () => Promise<void>;
  readonly renderClipboard: () => Promise<void>;
  readonly getBaseStyles: () => string[];
  readonly openStyleVariantMenu: (x: number, y: number, baseStyle: string, family: StyleFamily) => void;
  readonly STYLE_VARIANT_LONG_PRESS_MS: number;
  readonly renderStyleFamilyList: () => void;
  readonly renderLegacyStyleMappingTable: () => void;
  readonly trackEditorDraft: { getTrackEditorFieldQueryValue(field: string): string; track: TrackRow | null; clear(): void; getTrackEditorDraftPayload: () => TrackEditorDraft | null; syncStyleBaseline(style: string): void; getEditedBpm(bpm: number | null): number | null | undefined; confirmTrackEditorDiscardIfDirty: () => Promise<boolean>; fillTrackEditorFields: (track: TrackRow) => void; refreshStyleOptions: (selected?: string) => void; initialize(): void; };
}

export const createStylesCatalogController = (deps: StylesCatalogControllerDependencies) => {
  const styleOptions = deps.styleOptions;
  const getDefaultStyleNames = () => [
    deps.t("defaultStyleTango"),
    deps.t("defaultStyleWaltz"),
    deps.t("defaultStyleMilonga"),
    deps.t("defaultStyleOther"),
  ].map((style) => style.trim()).filter(Boolean);

  const normalizeStyleList = (styles: string[]) =>
    styles
      .map((style) => normalizeStyleName(style))
      .filter(Boolean)
      .sort();

  const toBaseStyleFilters = (styles: string[]) =>
    Array.from(
      new Set(
        styles
          .map((style) => splitStyleLabel(style).base || normalizeStyleName(style))
          .filter(Boolean),
      ),
    );

  const canonicalizeStyleForMatching = (style: string) => {
    const normalized = normalizeStyleName(style);
    if (!normalized) {
      return "";
    }
    return normalized
      .split(/\s+/)
      .map((token) => token.trim())
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b))
      .join(" ");
  };

  const styleListsMatch = (left: string[], right: string[]) => {
    const normalizedLeft = normalizeStyleList(left);
    const normalizedRight = normalizeStyleList(right);
    if (normalizedLeft.length !== normalizedRight.length) {
      return false;
    }
    return normalizedLeft.every((value, index) => value === normalizedRight[index]);
  };

  const ensureDefaultStyles = async (mode: "init" | "language") => {
    if (!window.tanda) {
      return;
    }
    const currentStyles = await window.tanda.listStyles();
    const defaults = getDefaultStyleNames();
    if (defaults.length === 0) {
      return;
    }
    const storedDefaultsRaw = localStorage.getItem(deps.DEFAULT_STYLE_NAMES_KEY);
    const storedDefaults = storedDefaultsRaw
      ? (JSON.parse(storedDefaultsRaw) as string[])
      : [];
    if (currentStyles.length === 0) {
      for (const style of defaults) {
        await window.tanda.addStyle(style);
      }
      localStorage.setItem(deps.DEFAULT_STYLE_NAMES_KEY, JSON.stringify(defaults));
      localStorage.setItem(deps.DEFAULT_STYLE_LANG_KEY, deps.getLanguage());
      return;
    }
    if (mode === "language") {
      if (storedDefaults.length === 0) {
        return;
      }
      if (!styleListsMatch(currentStyles, storedDefaults)) {
        return;
      }
      const result = await window.tanda.replaceDefaultStyles({
        oldStyles: storedDefaults,
        newStyles: defaults,
      });
      if (result?.ok) {
        localStorage.setItem(deps.DEFAULT_STYLE_NAMES_KEY, JSON.stringify(defaults));
        localStorage.setItem(deps.DEFAULT_STYLE_LANG_KEY, deps.getLanguage());
      }
    }
  };

  const loadStyles = async () => {
    if (!window.tanda || !styleOptions) {
      return;
    }
    let styles = await window.tanda.listStyles();
    if (styles.length === 0) {
      await ensureDefaultStyles("init");
      styles = await window.tanda.listStyles();
    }
    deps.availableStyles = styles;
    deps.styleDefinitions = await window.tanda.listStyleDefinitions();
    deps.styleFamilies = await window.tanda.listStyleFamilies();
    if (deps.styleFamilies.length === 0) {
      const legacy = deps.getStyleFamilies();
      const initial = legacy.length > 0
        ? legacy
        : deriveFamiliesFromStyles(deps.availableStyles).length > 0
          ? deriveFamiliesFromStyles(deps.availableStyles)
          : parseStyleFamilies(deps.DEFAULT_STYLE_FAMILIES);
      deps.styleFamilies = mergeFamilyVariantsFromStyles(initial, deps.availableStyles);
      const result = await window.tanda.replaceStyleFamilies(deps.styleFamilies);
      if (result.ok) localStorage.removeItem(deps.STYLE_FAMILIES_KEY);
      deps.styleFamilies = await window.tanda.listStyleFamilies();
    }
    if (deps.styleFamilies.length > 0) {
      localStorage.removeItem(deps.STYLE_FAMILIES_KEY);
    }
    const storedFamilies = serializeStyleFamilies(deps.styleFamilies);
    deps.styleFamilies = mergeFamilyVariantsFromStyles(deps.styleFamilies, deps.availableStyles);
    const reconciledFamilies = serializeStyleFamilies(deps.styleFamilies);
    if (reconciledFamilies !== storedFamilies) {
      await window.tanda.replaceStyleFamilies(deps.styleFamilies);
    }
    const desiredStyles = new Set(
      Object.values(styleFamilyMapFromFamilies(deps.styleFamilies)).flat().map((style) =>
        normalizeStyleName(style),
      ),
    );
    const existingStyles = new Set(deps.availableStyles.map((style) => normalizeStyleName(style)));
    const missingStyles = Array.from(desiredStyles).filter((style) => !existingStyles.has(style));
    if (missingStyles.length > 0) {
      for (const style of missingStyles) {
        await window.tanda.addStyle(style);
      }
      deps.availableStyles = await window.tanda.listStyles();
      deps.styleDefinitions = await window.tanda.listStyleDefinitions();
    }
    deps.familyStyleIndex = buildFamilyStyleIndex(deps.availableStyles);
    deps.closeStyleVariantMenu();
    styleOptions.innerHTML = "";
    const allButton = document.createElement("button");
    allButton.textContent = deps.t("styleAll");
    allButton.classList.toggle(
      "active",
      deps.selectedStyles.length === 0,
    );
    allButton.addEventListener("click", () => {
      deps.selectedStyles = [];
      loadStyles();
      deps.refreshSearch();
      deps.renderClipboard();
    });
    styleOptions.appendChild(allButton);
    deps.getBaseStyles().forEach((style) => {
      const button = document.createElement("button");
      const selectedVariantStyle = deps.selectedStyles.reduce<string | null>((found, selectedStyle) => {
        if (found) {
          return found;
        }
        const parts = splitStyleLabel(selectedStyle);
        return parts.base === style && parts.variant ? selectedStyle : null;
      }, null);
      button.textContent = selectedVariantStyle
        ? formatStylePillLabel(selectedVariantStyle, deps.styleFamilies)
        : style;
      button.classList.toggle(
        "active",
        deps.selectedStyles.includes(style) ||
          deps.selectedStyles.some((selected) => splitStyleLabel(selected).base === style),
      );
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
        const hasBase = deps.selectedStyles.some(
          (value) => splitStyleLabel(value).base === style || value === style,
        );
        if (hasBase) {
          deps.selectedStyles = deps.selectedStyles.filter(
            (value) => splitStyleLabel(value).base !== style && value !== style,
          );
        } else {
          deps.selectedStyles = [...deps.selectedStyles, style];
        }
        loadStyles();
        deps.refreshSearch();
        deps.renderClipboard();
      });
      button.addEventListener("contextmenu", (event) => {
        event.preventDefault();
        const family = deps.styleFamilies.find((item) => item.base === style);
        if (!family || family.variants.length === 0) {
          return;
        }
        clearLongPress();
        deps.openStyleVariantMenu(event.clientX, event.clientY, style, family);
      });
      button.addEventListener("mousedown", (event) => {
        if (event.button !== 0) {
          return;
        }
        const family = deps.styleFamilies.find((item) => item.base === style);
        if (!family || family.variants.length === 0) {
          return;
        }
        clearLongPress();
        longPressTimer = window.setTimeout(() => {
          longPressTimer = null;
          const rect = button.getBoundingClientRect();
          button.dataset.longPressHandled = "1";
          deps.openStyleVariantMenu(
            rect.left + Math.min(rect.width - 8, 24),
            rect.bottom + 4,
            style,
            family,
          );
        }, deps.STYLE_VARIANT_LONG_PRESS_MS);
      });
      button.addEventListener("mouseup", clearLongPress);
      button.addEventListener("mouseleave", clearLongPress);
      button.addEventListener("touchstart", () => {
        const family = deps.styleFamilies.find((item) => item.base === style);
        if (!family || family.variants.length === 0) {
          return;
        }
        clearLongPress();
        longPressTimer = window.setTimeout(() => {
          longPressTimer = null;
          const rect = button.getBoundingClientRect();
          button.dataset.longPressHandled = "1";
          deps.openStyleVariantMenu(
            rect.left + Math.min(rect.width - 8, 24),
            rect.bottom + 4,
            style,
            family,
          );
        }, deps.STYLE_VARIANT_LONG_PRESS_MS);
      });
      button.addEventListener("touchend", clearLongPress);
      button.addEventListener("touchcancel", clearLongPress);
      styleOptions.appendChild(button);
    });
    deps.renderStyleFamilyList();
    deps.renderLegacyStyleMappingTable();
    if (deps.trackEditorDraft.track) {
      deps.trackEditorDraft.refreshStyleOptions();
    }
  };


  const getActiveStyleFilter = () => {
    return deps.selectedStyles;
  };

  const getExpandedStyleFilter = () => {
    const active = getActiveStyleFilter();
    const baseStyles = active.filter((style) => !splitStyleLabel(style).variant);
    const explicitVariants = active
      .filter((style) => splitStyleLabel(style).variant)
      .map((style) => normalizeStyleName(style))
      .filter(Boolean);
    return Array.from(
      new Set([
        ...expandStyleFilters(baseStyles, deps.familyStyleIndex),
        ...explicitVariants,
      ]),
    );
  };

  const styleMatchesFilter = (style: string, filters: string[]) => {
    const normalized = normalizeStyleName(style);
    if (!normalized) {
      return false;
    }
    if (filters.includes(normalized)) {
      return true;
    }
    const { base } = splitStyleLabel(normalized);
    return base ? filters.includes(base) : false;
  };

  return {
    toBaseStyleFilters,
    loadStyles,
    canonicalizeStyleForMatching,
    getExpandedStyleFilter,
    getActiveStyleFilter,
    styleMatchesFilter,
    ensureDefaultStyles,
  };
};
