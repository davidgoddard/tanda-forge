import { expect, test } from "@playwright/test";
import { launchSeededApp } from "./support/electron-app";

test("measures renderer reload through search and playlist restoration", async () => {
  const { page, close } = await launchSeededApp("full");
  try {
    const samples: number[] = [];
    for (let i = 0; i < 7; i++) {
      await page.reload();
      await page.waitForFunction(() =>
        performance.getEntriesByName("tanda:workspace-ready", "mark").length === 1,
      );
      const elapsed = await page.evaluate(() =>
        performance.getEntriesByName("tanda:workspace-ready", "mark")[0].startTime,
      );
      expect(elapsed).toBeGreaterThan(0);
      if (i > 0) samples.push(elapsed);
    }
    samples.sort((a, b) => a - b);
    console.log("Workspace ready (ms):", samples.map((ms) => ms.toFixed(1)).join(", "));
  } finally {
    await close();
  }
});
