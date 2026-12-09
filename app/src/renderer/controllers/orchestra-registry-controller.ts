import { ORCHESTRA_SEED_DATA } from "../../shared/orchestra-seed.js";
import {
convertSeedToRegistry,
normalizeRegistryEntry,
type OrchestraRegistryEntry,
} from "../../shared/orchestra-registry.js";

interface OrchestraRegistryControllerOptions {
  storage: Storage;
  storageKey: string;
  list: HTMLElement | null;
  t: (key: string) => string;
  getRegistry: () => OrchestraRegistryEntry[];
  setRegistry: (registry: OrchestraRegistryEntry[]) => void;
  getFilter: () => string;
  onSave: () => void;
}

export const createOrchestraRegistryController = (
  options: OrchestraRegistryControllerOptions,
) => {
  const save = () => {
    options.storage.setItem(options.storageKey, JSON.stringify(options.getRegistry()));
    options.onSave();
  };

  const load = () => {
    const fallback = () => convertSeedToRegistry(ORCHESTRA_SEED_DATA);
    const raw = options.storage.getItem(options.storageKey);
    if (!raw) {
      options.setRegistry(fallback());
      options.storage.setItem(options.storageKey, JSON.stringify(options.getRegistry()));
      return;
    }
    try {
      const parsed = JSON.parse(raw) as OrchestraRegistryEntry[];
      options.setRegistry(
        Array.isArray(parsed)
          ? parsed
              .filter((entry) => entry && typeof entry.canonical === "string")
              .map((entry) => normalizeRegistryEntry(entry))
          : fallback(),
      );
    } catch {
      options.setRegistry(fallback());
    }
  };

  const render = () => {
    if (!options.list) return;
    options.list.innerHTML = "";
    const filter = options.getFilter().trim().toLowerCase();
    options.getRegistry()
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
        remove.textContent = options.t("orchestraDelete");
        remove.addEventListener("click", () => {
          options.setRegistry(options.getRegistry().filter((item) => item.id !== entry.id));
          save();
          render();
        });
        row.append(canonical, aliases, related, remove);
        options.list!.appendChild(row);
      });
  };

  return { load, render, save };
};

const splitList = (value: string) =>
  value.split(",").map((item) => item.trim()).filter(Boolean);
