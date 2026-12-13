import {
  ANY_STYLE_CODE,
  formatSequenceInput,
  formatSequenceRule,
  parseSequence,
  type SequenceAlternative,
  type StyleMap,
} from "../../../shared/playlist-sequence.js";
import { splitStyleLabel } from "../../../shared/style-families.js";
import { setRemoveButtonIcon } from "../../modules/remove-button.js";

const STORAGE_KEY = "tanda-playlist-patterns";
const DB_KEY = "playlist.patterns.v1";
const ACTIVE_PATTERN_KEY = "tanda-playlist-active-pattern";

type Pattern = {
  id: string;
  name: string;
  sequence: string;
  cortina: string;
  size: number;
};

const isPattern = (value: unknown): value is Pattern => {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<Pattern>;
  return typeof row.id === "string" && typeof row.name === "string" &&
    typeof row.sequence === "string" && typeof row.cortina === "string" &&
    typeof row.size === "number" && Number.isInteger(row.size) && row.size > 0;
};

const readLegacyPatterns = (): Pattern[] => {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter(isPattern) : [];
  } catch {
    return [];
  }
};

export const initializePlaylistPatterns = async (deps: {
  sequence: HTMLInputElement;
  cortina: HTMLSelectElement;
  size: HTMLInputElement;
  readActiveSettings: () => Pick<Pattern, "sequence" | "cortina" | "size">;
  getStyleMap: () => StyleMap;
  getSequenceError: (sequence: string) => string;
  canApply: () => boolean;
  setStatus: (message: string) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
}) => {
  const root = document.querySelector("#playlist-patterns");
  const table = root?.querySelector("tbody");
  const name = root?.querySelector<HTMLInputElement>("#playlist-pattern-name");
  const editor = root?.querySelector<HTMLDialogElement>("#playlist-pattern-editor");
  const slots = root?.querySelector("#playlist-pattern-slots");
  if (!root || !table || !name || !editor || !slots) return;

  const stored = await window.tanda?.getLibrarySetting(DB_KEY);
  let patterns = Array.isArray(stored) ? stored.filter(isPattern) : readLegacyPatterns();
  if (!Array.isArray(stored) && localStorage.getItem(STORAGE_KEY) === null) {
    patterns = [{
      id: crypto.randomUUID(),
      name: deps.t("playlistPatternExisting"),
      ...deps.readActiveSettings(),
    }];
  }
  if (!Array.isArray(stored)) {
    const result = await window.tanda?.setLibrarySetting(DB_KEY, patterns);
    if (result?.ok) localStorage.removeItem(STORAGE_KEY);
  }
  let draft: SequenceAlternative[][] = [];
  let chosenId = localStorage.getItem(ACTIVE_PATTERN_KEY);
  let editingId: string | undefined;
  const save = root.querySelector<HTMLButtonElement>("#playlist-pattern-save");
  const button = (key: string, action: () => void) => {
    const element = document.createElement("button");
    element.type = "button";
    element.textContent = deps.t(key);
    element.addEventListener("click", action);
    return element;
  };
  const cortinaLabel = (value: string) =>
    Array.from(deps.cortina.options).find((option) => option.value === value)?.textContent ??
    (value || deps.t("cortinaNone"));
  const matchesActive = (pattern: Pattern) => {
    const active = deps.readActiveSettings();
    return formatSequenceInput(pattern.sequence) === formatSequenceInput(active.sequence) &&
      pattern.cortina === active.cortina && pattern.size === active.size;
  };
  const updateSaveLabel = () => {
    const original = patterns.find(({ id }) => id === editingId);
    if (save) save.textContent = deps.t(original?.name === name.value.trim()
      ? "playlistPatternSaveChanges" : "playlistPatternSave");
  };
  const loadFields = (settings: Pick<Pattern, "sequence" | "cortina" | "size">) => {
    deps.sequence.value = formatSequenceInput(settings.sequence);
    delete deps.sequence.dataset.invalid;
    deps.sequence.title = "";
    deps.cortina.querySelector("option[data-pattern-unavailable]")?.remove();
    if (!Array.from(deps.cortina.options).some((option) => option.value === settings.cortina)) {
      const option = new Option(cortinaLabel(settings.cortina), settings.cortina);
      option.dataset.patternUnavailable = "1";
      option.disabled = true;
      deps.cortina.add(option);
    }
    deps.cortina.value = settings.cortina;
    deps.size.value = String(settings.size);
  };
  const loadForEditing = (pattern: Pattern) => {
    editingId = pattern.id;
    name.value = pattern.name;
    loadFields(pattern);
    updateSaveLabel();
  };
  const resetEditor = () => {
    editingId = undefined;
    name.value = "";
    loadFields(deps.readActiveSettings());
    updateSaveLabel();
  };
  const getActivePattern = () =>
    patterns.find((pattern) => pattern.id === chosenId && matchesActive(pattern)) ??
    patterns.find(matchesActive);
  const updateSelection = () => {
    const active = getActivePattern();
    table.querySelectorAll<HTMLInputElement>("input[type=radio]").forEach((radio) => {
      radio.checked = radio.value === active?.id;
    });
  };
  const write = (next: Pattern[]) => {
    void window.tanda?.setLibrarySetting(DB_KEY, next);
    patterns = next;
    renderTable();
  };
  const getValidationError = (sequence: string) => {
    const message = deps.getSequenceError(sequence);
    return message ? deps.t("statusPlaylistSequenceInvalid", { message }) : "";
  };
  const validate = (sequence: string) => {
    const error = getValidationError(sequence);
    if (error) deps.setStatus(error);
    return !error;
  };
  const apply = (pattern: Pattern): string => {
    if (!deps.canApply()) {
      return deps.t("playlistPatternStopPlayback");
    }
    if (!Array.from(deps.cortina.options).some((option) => option.value === pattern.cortina && !option.disabled)) {
      return deps.t("playlistPatternMissingCortina");
    }
    const error = getValidationError(pattern.sequence);
    if (error) return error;

    chosenId = pattern.id;
    localStorage.setItem(ACTIVE_PATTERN_KEY, chosenId);
    const cortinaChanged = deps.readActiveSettings().cortina !== pattern.cortina;
    resetEditor();
    deps.size.value = String(pattern.size);
    deps.size.dispatchEvent(new Event("change"));
    deps.sequence.value = pattern.sequence;
    deps.sequence.dispatchEvent(new Event("change"));
    if (cortinaChanged) {
      deps.cortina.value = pattern.cortina;
      deps.cortina.dispatchEvent(new Event("change"));
    }
    updateSelection();
    return "";
  };
  function renderTable() {
    table!.replaceChildren();
    for (const pattern of patterns) {
      const row = table!.insertRow();
      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = "playlist-pattern";
      radio.value = pattern.id;
      radio.setAttribute("aria-label", deps.t("playlistPatternSelect", { name: pattern.name }));
      radio.addEventListener("click", () => {
        const error = apply(pattern);
        if (error) {
          deps.setStatus(error);
          updateSelection();
        }
      });
      row.insertCell().append(radio);
      const edit = button("playlistPatternEdit", () => {
        loadForEditing(pattern);
        name?.focus();
      });
      edit.textContent = pattern.name;
      edit.className = "playlist-pattern-load";
      const sequence = document.createElement("div");
      sequence.className = "playlist-pattern-sequence";
      sequence.textContent = formatSequenceInput(pattern.sequence);
      row.insertCell().append(edit, sequence);
      row.addEventListener("click", (event) => {
        if (event.target instanceof Element && !event.target.closest("button, input")) loadForEditing(pattern);
      });
      for (const value of [cortinaLabel(pattern.cortina), String(pattern.size)]) {
        row.insertCell().textContent = value;
      }
      const remove = button("playlistPatternDelete", () => {
        if (editingId === pattern.id) resetEditor();
        if (chosenId === pattern.id) {
          chosenId = null;
          localStorage.removeItem(ACTIVE_PATTERN_KEY);
        }
        write(patterns.filter(({ id }) => id !== pattern.id));
      });
      setRemoveButtonIcon(remove, deps.t("playlistPatternDeleteNamed", { name: pattern.name }));
      row.insertCell().append(remove);
    }
    updateSelection();
  }
  name.addEventListener("input", updateSaveLabel);
  root.querySelector("#playlist-pattern-reset")?.addEventListener("click", resetEditor);
  save?.addEventListener("click", () => {
    const patternName = name.value.trim();
    const sequence = deps.sequence.value.trim();
    const size = Number(deps.size.value);
    if (!patternName) {
      name.focus();
      return;
    }
    if (!Number.isInteger(size) || size < 1 || !validate(sequence)) return;
    const original = patterns.find(({ id }) => id === editingId);
    const replace = original?.name === patternName;
    const pattern = {
      id: replace ? original.id : crypto.randomUUID(),
      name: patternName, sequence, cortina: deps.cortina.value, size,
    };
    write(replace ? patterns.map((row) => row.id === pattern.id ? pattern : row) : [...patterns, pattern]);
    loadForEditing(pattern);
  });
  for (const field of [deps.sequence, deps.cortina, deps.size]) {
    for (const type of ["input", "change"]) {
      field.addEventListener(type, (event) => {
        if (editingId) event.stopImmediatePropagation();
      }, { capture: true });
    }
    field.addEventListener("input", updateSelection);
    field.addEventListener("change", updateSelection);
  }
  const select = (label: string, options: Array<[string, string]>, current: string) => {
    const input = document.createElement("select");
    input.setAttribute("aria-label", label);
    if (!options.some(([value]) => value === current)) options.push([current, current]);
    for (const [value, text] of options) input.add(new Option(text, value));
    input.value = current;
    return input;
  };
  const newAlternative = (): SequenceAlternative => ({
    count: Math.max(1, Number(deps.size.value) || 1),
    code: ANY_STYLE_CODE,
  });
  const renderSlots = () => {
    slots.replaceChildren();
    const map = deps.getStyleMap();
    const families: Array<[string, string]> = [
      [ANY_STYLE_CODE, deps.t("playlistPatternAnyStyle")],
      ...Object.entries(map).map(([code, styles]): [string, string] => [code, styles[0] ?? code]),
    ];
    draft.forEach((alternatives, index) => {
      const group = document.createElement("div");
      group.className = "playlist-pattern-slot";
      group.setAttribute("role", "group");
      group.setAttribute("aria-label", deps.t("playlistPatternSlot", { index: index + 1 }));
      const label = document.createElement("span");
      label.className = "playlist-pattern-position";
      label.textContent = String(index + 1);
      label.setAttribute("aria-hidden", "true");
      const choices = document.createElement("div");
      choices.className = "playlist-pattern-choices";
      group.append(label, choices);
      alternatives.forEach((alternative, choice) => {
        const line = document.createElement("div");
        line.className = "playlist-pattern-option";
        const count = document.createElement("input");
        count.type = "number";
        count.min = "1";
        count.required = true;
        count.setAttribute("aria-label", deps.t("defaultTandaSize"));
        count.value = String(alternative.count);
        count.addEventListener("input", () => { alternative.count = Number(count.value); });
        const style = select(deps.t("playlistPatternStyle"), [...families], alternative.code);
        const styles = alternative.code === ANY_STYLE_CODE ? Object.values(map).flat() : map[alternative.code] ?? [];
        const variants = [...new Set(styles.map((value) => splitStyleLabel(value).variant).filter(Boolean))];
        const subtype = select(deps.t("playlistPatternSubtype"), [
          ["", deps.t("playlistPatternAnySubtype")], ...variants.map((value): [string, string] => [value, value]),
        ], alternative.subtype ?? "");
        style.addEventListener("change", () => {
          alternative.code = style.value;
          delete alternative.subtype;
          renderSlots();
          groupAt(index)?.querySelectorAll("select")[choice * 2]?.focus();
        });
        subtype.addEventListener("change", () => { alternative.subtype = subtype.value || undefined; });
        line.append(count, style, subtype);
        if (alternatives.length > 1) {
          const remove = button("playlistPatternRemoveOption", () => {
            alternatives.splice(choice, 1);
            renderSlots();
            groupAt(index)?.querySelector("input")?.focus();
          });
          remove.classList.add("playlist-pattern-remove-option");
          setRemoveButtonIcon(remove, deps.t("playlistPatternRemoveOption"));
          line.append(remove);
        }
        choices.append(line);
      });
      const actions = document.createElement("details");
      actions.className = "playlist-pattern-actions";
      actions.setAttribute("name", "playlist-pattern-slot-menu");
      const summary = document.createElement("summary");
      summary.title = deps.t("playlistPatternActions");
      summary.setAttribute("aria-label", summary.title);
      summary.textContent = "⋯";
      const menu = document.createElement("div");
      menu.className = "playlist-pattern-action-list";
      menu.append(
        button("playlistPatternAddOption", () => {
          alternatives.push(newAlternative());
          renderSlots();
          groupAt(index)?.querySelectorAll("input")[alternatives.length - 1]?.focus();
        }),
        button("playlistPatternDuplicate", () => {
          draft.splice(index + 1, 0, alternatives.map((choice) => ({ ...choice })));
          renderSlots();
          groupAt(index + 1)?.querySelector("input")?.focus();
        }),
      );
      for (const [offset, key] of [[-1, "playlistPatternUp"], [1, "playlistPatternDown"]] as const) {
        const to = index + offset;
        const move = button(key, () => {
          [draft[index], draft[to]] = [draft[to], draft[index]];
          renderSlots();
          groupAt(to)?.querySelector("input")?.focus();
        });
        move.disabled = to < 0 || to >= draft.length;
        menu.append(move);
      }
      menu.append(button("playlistPatternRemoveSlot", () => {
        draft.splice(index, 1);
        renderSlots();
        const next = groupAt(Math.min(index, draft.length - 1))?.querySelector("input");
        (next ?? root.querySelector<HTMLButtonElement>("#playlist-pattern-add-slot"))?.focus();
      }));
      actions.append(summary, menu);
      group.append(actions);
      slots.append(group);
    });
  };
  const groupAt = (index: number) => slots.querySelectorAll(".playlist-pattern-slot")[index];
  root.querySelector("#playlist-pattern-edit")?.addEventListener("click", () => {
    draft = parseSequence(deps.sequence.value).map(({ alternatives }) => alternatives);
    renderSlots();
    editor.showModal();
  });
  root.querySelector("#playlist-pattern-add-slot")?.addEventListener("click", () => {
    draft.push([newAlternative()]);
    renderSlots();
    groupAt(draft.length - 1)?.querySelector("input")?.focus();
  });
  root.querySelector("#playlist-pattern-editor-save")?.addEventListener("click", () => {
    // Editing a stored pattern does not apply it to the live playlist: field
    // change propagation is suppressed while editingId is set. Only protect
    // edits to the current, active sequence during playback or Live mode.
    if (!editingId && !deps.canApply()) {
      deps.setStatus(deps.t("playlistPatternStopPlayback"));
      return;
    }
    for (const input of Array.from(slots.querySelectorAll("input"))) {
      if (!input.reportValidity()) return;
    }
    const sequence = draft.map((alternatives) => formatSequenceRule({ ...alternatives[0], alternatives })).join(" ");
    if (!validate(sequence)) return;
    deps.sequence.value = sequence;
    deps.sequence.dispatchEvent(new Event("change"));
    editor.close();
  });
  renderTable();
  return {
    getClearDialogPatterns: () => ({
      activeId: getActivePattern()?.id,
      options: patterns.map((pattern) => ({
        id: pattern.id,
        label: `${pattern.name} — ${formatSequenceInput(pattern.sequence)}`,
        apply: () => apply(pattern),
      })),
    }),
  };
};
