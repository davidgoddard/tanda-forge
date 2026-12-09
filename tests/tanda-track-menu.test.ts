import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";

describe("tanda editor track menu", () => {
  const renderer = fs.readFileSync(
    path.join(process.cwd(), "app/src/renderer/renderer.ts"),
    "utf8",
  );

  const designer = fs.readFileSync("app/src/renderer/controllers/tanda-designer-view.ts", "utf8");
  const editActions = fs.readFileSync("app/src/renderer/controllers/tanda-edit-actions.ts", "utf8");
  const menus = fs.readFileSync("app/src/renderer/controllers/renderer-row-menus.ts", "utf8");

  it("keeps preview and move actions outside the shared overflow menu", () => {
    expect(designer).toContain('menu.className = "tanda-track-menu"');
    expect(designer).toContain('menuButton.dataset.action = "tanda-track-menu"');
    expect(designer).toContain("actions.append(upButton, downButton)");
  });

  it("offers edit, search, conditional find, clipboard, and discard actions", () => {
    expect(designer).toContain('"tanda-edit-track"');
    expect(designer).toContain('"tanda-search-track"');
    expect(designer).toContain('"tanda-find-track-tandas"');
    expect(designer).toContain('"tanda-remove"');
    expect(designer).toContain('"tanda-discard-track"');
    expect(designer).toContain(
      "isTrackUsedInOtherTanda(deps.trackTandaUsageCache.get(trackId), tanda)",
    );
    expect(renderer).toContain(
      "usage.tandaIds.some((id) => !editedSavedIds.has(id))",
    );
  });

  it("only sends the track to the clipboard for the clipboard action", () => {
    expect(editActions).toContain(
      'if (trackId && action === "tanda-remove")',
    );
    expect(editActions).toContain(
      'if (action === "tanda-remove" || action === "tanda-discard-track")',
    );
  });

  it("preserves an added track's style when activating the Designer", () => {
    expect(renderer).toContain(
      'if (hostTab === "tanda-designer-tab") {\n    preserveDesignerSourceStylesOnNextTabActivation = true;',
    );
    expect(renderer).toContain("activateRightTab(hostTab)");
  });

  it("keeps tanda variant menus mounted until the selection click completes", () => {
    const start = menus.indexOf("const openTandaStyleVariantMenu =");
    const end = menus.indexOf("const getClipboardMoveTargets =", start);
    const implementation = menus.slice(start, end);

    expect(implementation).toContain('item.addEventListener("click"');
    expect(implementation).not.toContain('item.addEventListener("pointerdown"');
    expect(implementation).not.toContain('item.addEventListener("pointerup"');
    expect(implementation).toContain("window.setTimeout(() => onSelectVariant(styleValue), 0)");
  });
});
