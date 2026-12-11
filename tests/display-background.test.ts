import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";

describe("display abstract background", () => {
  it("uses the lighter strong overlay in both initial and runtime fallback state", () => {
    const css = fs.readFileSync(
      path.join(process.cwd(), "app/src/renderer/display.css"),
      "utf8",
    );
    const runtime = fs.readFileSync(
      path.join(process.cwd(), "app/src/renderer/display.js"),
      "utf8",
    );

    expect(css).toContain("--display-overlay-strong: 0.28;");
    expect(runtime).toContain("const strong = hasNormalImages ? imageDimOpacity : 0.28;");
  });
});

describe("display window movement", () => {
  it("provides a generous drag region without a full-window no-drag override", () => {
    const css = fs.readFileSync(
      path.join(process.cwd(), "app/src/renderer/display.css"),
      "utf8",
    );
    const bodyRule = css.match(/body\s*\{([^}]*)\}/)?.[1] ?? "";
    const dragStripRule = css.match(/\.drag-strip\s*\{([^}]*)\}/)?.[1] ?? "";

    expect(bodyRule).not.toContain("app-region: no-drag");
    expect(dragStripRule).toContain("height: 64px;");
    expect(dragStripRule).toMatch(/(?:^|\n)\s*app-region: drag;/);
    expect(dragStripRule).toMatch(/(?:^|\n)\s*-webkit-app-region: drag;/);
  });
});

describe("display text wrapping", () => {
  it("caps two-line text blocks without exposing a partial third line", () => {
    const css = fs.readFileSync(
      path.join(process.cwd(), "app/src/renderer/display-text.css"),
      "utf8",
    );

    const expectedRules = [
      ["display-title", "1.15", "2.3"],
      ["display-artist", "1.15", "2.3"],
      ["display-singer", "1.15", "2.3"],
    ] as const;

    expectedRules.forEach(([className, lineHeight, maxHeight]) => {
      const rule =
        css.match(new RegExp(`(?:^|\\n)\\.${className}\\s*\\{([^}]*)\\}`))?.[1] ?? "";
      expect(rule).toContain("-webkit-line-clamp: 2;");
      expect(rule).toContain(`line-height: ${lineHeight};`);
      expect(rule).not.toContain("padding-");
      expect(rule).toContain(`max-height: ${maxHeight}em;`);
    });
  });

  it("can measure and shrink individual overflowing fields", () => {
    const css = fs.readFileSync(
      path.join(process.cwd(), "app/src/renderer/display-text.css"),
      "utf8",
    );
    const runtime = fs.readFileSync(
      path.join(process.cwd(), "app/src/renderer/display-text.js"),
      "utf8",
    );

    expect(css).toContain("var(--display-field-fit-scale)");
    expect(runtime).toContain("const fieldTextFits =");
    expect(runtime).toContain("probe.scrollHeight <= lineHeight * lineLimit + 1");
    expect(runtime).toContain("const compactMinScale = 0.72;");
    expect(runtime).toContain("for (let attempt = 0; attempt < 10; attempt += 1)");
  });
});

describe("desktop background selection reporting", () => {
  it.each(["normal", "cortina"])("reports the displayed %s image identity", async (mode) => {
    const { runInNewContext } = await import("node:vm");
    const runtime = fs.readFileSync(path.join(process.cwd(), "app/src/renderer/display.js"), "utf8");
    const start = runtime.indexOf("const advanceBackground =");
    const end = runtime.indexOf("const applyBackgroundMode =", start);
    const normal = { id: "normal-id", url: "data:image/png;base64,bm9ybWFs" };
    const cortina = { id: "cortina-id", url: "data:image/png;base64,Y29ydGluYQ==" };
    const imageB = { style: { backgroundImage: "" } };
    const cortinaImageB = { style: { backgroundImage: "" } };
    const reported: string[] = [];
    await runInNewContext(runtime.slice(start, end) + "advanceBackground()", {
      mode, useBackgroundImages: true, normalImages: [normal], cortinaImages: [cortina],
      normalQueue: [normal], cortinaQueue: [cortina], activeNormalLayer: "a", activeCortinaLayer: "a",
      imageA: { style: {} }, imageB, cortinaImageA: { style: {} }, cortinaImageB,
      lastNormalBackground: null, reportBackground: (id: string) => reported.push(id),
      setLayerVisible: () => {}, scheduleRotation: () => {}, shuffle: (items: unknown[]) => [...items],
    });
    const selected = mode === "normal" ? normal : cortina;
    expect(reported).toEqual([selected.id]);
    expect((mode === "normal" ? imageB : cortinaImageB).style.backgroundImage).toBe(`url("${selected.url}")`);
  });
});

describe("browser display background transitions", () => {
  it("fades to the default background if a replacement stays unavailable", async () => {
    const { runInNewContext } = await import("node:vm");
    const runtime = fs.readFileSync(path.join(process.cwd(), "app/src/renderer/remote-board.js"), "utf8");
    const display = { mode: "normal", useBackgroundImages: true };
    const changes: unknown[] = [];
    let now = 4999;
    const draw = runInNewContext(
      runtime.slice(0, runtime.indexOf("const nodes")) +
      runtime.slice(runtime.indexOf("const draw"), runtime.indexOf("const syncFullscreenButton")) + "draw",
      {
        latest: { display, background: { group: "images", normalAssets: [{ id: "next" }],
          timeline: { assetIds: ["next"], epochMs: 0, intervalMs: 20000, fadeMs: 2500 } } },
        shown: display, shownGroup: "cortina_images", pendingMode: "normal", pendingSince: 0,
        performance: { now: () => now }, clockOffset: 0, cache: new Map(),
        updateAssets: () => {}, setImage: (...args: unknown[]) => changes.push(args),
      },
    );
    draw();
    expect(changes).toEqual([]);
    now = 5000;
    draw();
    expect(changes).toEqual([[undefined, 2500]]);
  });

  it("fades the undimmed cortina layer above the normal image in both directions", async () => {
    const { runInNewContext } = await import("node:vm");
    const runtime = fs.readFileSync(
      path.join(process.cwd(), "app/src/renderer/remote-board.js"),
      "utf8",
    );

    const animations: unknown[] = [];
    const layer = () => ({
      src: "", hidden: true, style: { filter: "" },
      classList: { toggle: () => {} },
      removeAttribute: () => {},
      animate(frames: unknown, options: unknown) {
        animations.push([this.src, this.style.filter, frames, options]);
        return { cancel: () => {} };
      },
    });
    runInNewContext(runtime.slice(0, runtime.indexOf("const nodes")) +
      runtime.slice(runtime.indexOf("const finishFade"), runtime.indexOf("const draw")) + `
      setImage("normal", 0, "images", 0.5);
      setImage("next-normal", 2500, "images", 0.5);
      finishFade();
      setImage("cortina", 2500, "cortina_images");
      finishFade();
      setImage("normal", 2500, "images", 0.5);
    `, {
      currentLayer: layer(), spareLayer: layer(), fade: undefined,
      shownImage: undefined, shownGroup: undefined, outgoingImage: undefined,
      reducedMotion: { matches: false },
      cache: new Map([["normal", "normal-src"], ["next-normal", "next-normal-src"], ["cortina", "cortina-src"]]),
    });
    const timing = { duration: 1000, easing: "ease-in-out" };
    expect(animations).toEqual([
      ["next-normal-src", "brightness(0.5)", [{ opacity: 0 }, { opacity: 1 }], { ...timing, duration: 2500 }],
      ["cortina-src", "brightness(1)", [{ opacity: 0 }, { opacity: 1 }], timing],
      ["cortina-src", "brightness(1)", [{ opacity: 1 }, { opacity: 0 }], timing],
    ]);
  });
});
