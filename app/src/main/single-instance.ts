import type { App, BrowserWindow } from "electron";

export const focusPrimaryWindow = (window: BrowserWindow | null) => {
  if (!window || window.isDestroyed()) {
    return;
  }
  if (window.isMinimized()) {
    window.restore();
  }
  if (!window.isVisible()) {
    window.show();
  }
  window.focus();
};

export const acquireSingleInstanceLock = (
  app: App,
  getPrimaryWindow: () => BrowserWindow | null,
) => {
  if (!app.requestSingleInstanceLock()) {
    return false;
  }
  app.on("second-instance", () => {
    focusPrimaryWindow(getPrimaryWindow());
  });
  return true;
};
