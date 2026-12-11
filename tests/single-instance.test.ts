import { describe, expect, it, vi } from "vitest";
import type { App, BrowserWindow } from "electron";
import {
  acquireSingleInstanceLock,
  focusPrimaryWindow,
} from "../app/src/main/single-instance";

const createWindow = (overrides: Partial<BrowserWindow> = {}) => ({
  isDestroyed: vi.fn(() => false),
  isMinimized: vi.fn(() => false),
  isVisible: vi.fn(() => true),
  restore: vi.fn(),
  show: vi.fn(),
  focus: vi.fn(),
  ...overrides,
}) as unknown as BrowserWindow;

describe("single instance guard", () => {
  it("refuses startup when another instance owns the lock", () => {
    const app = {
      requestSingleInstanceLock: vi.fn(() => false),
      on: vi.fn(),
    } as unknown as App;

    expect(acquireSingleInstanceLock(app, () => null)).toBe(false);
    expect(app.on).not.toHaveBeenCalled();
  });

  it("focuses the primary window when a second launch is attempted", () => {
    let secondInstanceListener: (() => void) | undefined;
    const app = {
      requestSingleInstanceLock: vi.fn(() => true),
      on: vi.fn((event: string, listener: () => void) => {
        if (event === "second-instance") secondInstanceListener = listener;
      }),
    } as unknown as App;
    const window = createWindow({
      isMinimized: vi.fn(() => true),
      isVisible: vi.fn(() => false),
    });

    expect(acquireSingleInstanceLock(app, () => window)).toBe(true);
    secondInstanceListener?.();

    expect(window.restore).toHaveBeenCalledOnce();
    expect(window.show).toHaveBeenCalledOnce();
    expect(window.focus).toHaveBeenCalledOnce();
  });

  it("does nothing when the primary window has been destroyed", () => {
    const window = createWindow({ isDestroyed: vi.fn(() => true) });

    focusPrimaryWindow(window);

    expect(window.focus).not.toHaveBeenCalled();
  });
});
