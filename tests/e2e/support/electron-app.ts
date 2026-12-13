import fs from "fs";
import os from "os";
import path from "path";
import { _electron as electron, type ElectronApplication, type Page } from "@playwright/test";
import type { SeedKind } from "./seed-data";
import { seedDataRoot } from "./seed-data";

export type LaunchedApp = {
  app: ElectronApplication;
  page: Page;
  tempRoot: string;
  close: (options?: { cleanup?: boolean }) => Promise<void>;
};

type LaunchOptions = {
  preserveAnalysisRefreshReminder?: boolean;
};

const waitForRendererReady = async (page: Page) => {
  await page.waitForSelector("#search-input");
  await page.waitForFunction(() => {
    const token = document.querySelector("#search-tracks")?.getAttribute("data-ready-token");
    return token !== null && Number.parseInt(token, 10) > 0;
  });
};

export const dismissAnalysisRefreshReminder = async (page: Page) => {
  await page.waitForFunction(() =>
    document.documentElement.dataset.analysisRefreshCheckStarted === "1");
  const reminder = page.locator(".confirm-modal:visible", {
    hasText: "Library analysis update",
  });
  if (!await reminder.isVisible()) return;
  await reminder.getByRole("button", { name: "Remind me next time" }).click();
  await reminder.waitFor({ state: "hidden" });
};

const launchWithRoots = async (
  tempRoot: string,
  dataRoot: string,
  userDataRoot: string,
): Promise<LaunchedApp> => {
  fs.mkdirSync(userDataRoot, { recursive: true });
  const launchEnv = {
    ...process.env,
    NODE_ENV: "test",
    TANDA_DATA_ROOT: dataRoot,
    TANDA_USER_DATA_ROOT: userDataRoot,
    ELECTRON_DISABLE_SECURITY_WARNINGS: "1",
  } as NodeJS.ProcessEnv;
  delete launchEnv.ELECTRON_RUN_AS_NODE;

  const app = await electron.launch({
    args: ["."],
    env: launchEnv,
  });

  const page = await app.firstWindow();
  await waitForRendererReady(page);

  const close = async (options?: { cleanup?: boolean }) => {
    await app.close();
    if (options?.cleanup ?? true) {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }
  };

  return { app, page, tempRoot, close };
};

export const launchSeededApp = async (
  kind: SeedKind,
  customize?: (payload: import("../../../app/src/shared/types").E2ESeedPayload) => void,
  options?: LaunchOptions,
): Promise<LaunchedApp> => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "tpl-e2e-"));
  const dataRoot = path.join(tempRoot, "data");
  const userDataRoot = path.join(tempRoot, "user-data");
  const seeded = seedDataRoot(dataRoot, kind);
  if (seeded.payload) customize?.(seeded.payload);
  const launched = await launchWithRoots(tempRoot, dataRoot, userDataRoot);
  if (seeded.payload) {
    await launched.page.evaluate(async (payload) => {
      await window.tanda?.seedE2eData(payload);
    }, seeded.payload);
    await launched.page.reload();
    await waitForRendererReady(launched.page);
  }
  if (!options?.preserveAnalysisRefreshReminder) {
    await dismissAnalysisRefreshReminder(launched.page);
  }
  return launched;
};

export const relaunchSeededApp = async (tempRoot: string): Promise<LaunchedApp> => {
  const dataRoot = path.join(tempRoot, "data");
  const userDataRoot = path.join(tempRoot, "user-data");
  return launchWithRoots(tempRoot, dataRoot, userDataRoot);
};
