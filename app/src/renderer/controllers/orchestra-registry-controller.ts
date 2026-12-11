import { setRemoveButtonIcon } from "../modules/remove-button.js";
import { ORCHESTRA_SEED_DATA } from "../../shared/orchestra-seed.js";
import {
  buildOrchestraAliasIndex,
  convertSeedToRegistry,
  normalizeRegistryEntry,
  resolveOrchestraCanonical,
  type OrchestraRegistryEntry,
} from "../../shared/orchestra-registry.js";

interface OrchestraRegistryControllerOptions {
  storage: Storage;
  storageKey: string;
  list: HTMLElement | null;
  t: (key: string) => string;
  filterInput: HTMLInputElement | null;
  onSave: () => void;
}

export const createOrchestraRegistryController = (
  options: OrchestraRegistryControllerOptions,
) => {
  let registry: OrchestraRegistryEntry[] = [];
  let aliasIndex = new Map<string, string>();
  let filterText = "";
  const fallback = () => convertSeedToRegistry(ORCHESTRA_SEED_DATA);
  const rebuildIndex = () => { aliasIndex = buildOrchestraAliasIndex(registry); };
  const save = () => {
    options.storage.setItem(options.storageKey, JSON.stringify(registry));
    rebuildIndex();
    options.onSave();
  };

  const load = () => {
    const raw = options.storage.getItem(options.storageKey);
    if (!raw) {
      registry = fallback();
      options.storage.setItem(options.storageKey, JSON.stringify(registry));
      rebuildIndex();
      return;
    }
    try {
      const parsed = JSON.parse(raw) as OrchestraRegistryEntry[];
      registry =
        Array.isArray(parsed)
          ? parsed
              .filter((entry) => entry && typeof entry.canonical === "string")
              .map((entry) => normalizeRegistryEntry(entry))
          : fallback();
    } catch {
      registry = fallback();
    }
    rebuildIndex();
  };

  const render = () => {
    if (!options.list) return;
    options.list.innerHTML = "";
    if (options.filterInput && options.filterInput.value !== filterText) {
      options.filterInput.value = filterText;
    }
    const filter = filterText.trim().toLowerCase();
    registry
      .filter((entry) =>
        !filter || [entry.canonical, ...entry.aliases, ...entry.related]
          .join(" ")
          .toLowerCase()
          .includes(filter),
      )
      .forEach((entry) => {
        const row = document.createElement("div");
        row.className = "orchestra-row";
        const canonical = document.createElement("input");
        canonical.type = "text";
        canonical.value = entry.canonical;
        canonical.placeholder = options.t("orchestraCanonicalLabel");
        canonical.addEventListener("change", () => {
          entry.canonical = canonical.value.trim();
        });
        const aliases = document.createElement("textarea");
        aliases.rows = 2;
        aliases.value = entry.aliases.join(", ");
        aliases.placeholder = options.t("orchestraAliasesLabel");
        aliases.addEventListener("change", () => {
          entry.aliases = splitList(aliases.value);
        });
        const related = document.createElement("input");
        related.type = "text";
        related.value = entry.related.join(", ");
        related.placeholder = options.t("orchestraRelatedLabel");
        related.addEventListener("change", () => {
          entry.related = splitList(related.value);
        });
        const remove = document.createElement("button");
        remove.type = "button";
        setRemoveButtonIcon(remove, options.t("orchestraDelete"));
        remove.addEventListener("click", () => {
          registry = registry.filter((item) => item.id !== entry.id);
          save();
          render();
        });
        row.append(canonical, aliases, related, remove);
        options.list!.appendChild(row);
      });
  };

  return {
    load,
    render,
    add: () => {
      registry.push(normalizeRegistryEntry({ canonical: "", aliases: [], related: [] }));
      render();
    },
    reset: () => {
      registry = fallback();
      save();
      render();
    },
    saveDraft: () => {
      if (registry.some((entry) => !entry.canonical.trim())) return false;
      registry = registry.map(normalizeRegistryEntry);
      save();
      render();
      return true;
    },
    setFilter: (value: string) => {
      filterText = value;
      render();
    },
    getCanonicalNames: () => registry.map((entry) => entry.canonical),
    resolveCanonical: (rawArtist: string) =>
      resolveOrchestraCanonical({ rawArtist, entries: registry, aliasIndex }),
  };
};

const splitList = (value: string) =>
  value.split(",").map((item) => item.trim()).filter(Boolean);
