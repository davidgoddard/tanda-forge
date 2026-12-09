import fs from "fs";
import { describe, expect, it } from "vitest";

describe("tanda designer playlist action", () => {
  it("always renders an add-to-playlist action using an independent playlist copy", () => {
    const actions = fs.readFileSync("app/src/renderer/controllers/tanda-edit-actions.ts", "utf8");
    const designer = fs.readFileSync("app/src/renderer/controllers/tanda-designer-view.ts", "utf8");
    expect(designer).toContain('playlistButton.dataset.action = "tanda-playlist"');
    expect(actions).toContain('cloneTandaWithNewId(tanda, "playlist")');
    expect(actions).toContain("playlistCopy.playlistUnsaved = true");
  });
});
