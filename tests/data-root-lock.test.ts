import { afterEach, describe, expect, it } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { DataRootInUseError, DataRootLock } from "../app/src/main/data-root-lock";

const roots: string[] = [];

const createRoot = () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "tanda-root-lock-"));
  roots.push(root);
  return root;
};

afterEach(() => {
  for (const root of roots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

describe("data root lock", () => {
  it("refuses a second owner until the first owner releases the shared root", () => {
    const root = createRoot();
    const first = new DataRootLock();
    const second = new DataRootLock();

    first.acquire(root);
    expect(() => second.acquire(root)).toThrow(DataRootInUseError);

    first.release();
    expect(() => second.acquire(root)).not.toThrow();
    second.release();
  });

  it("keeps the original root locked if acquiring a replacement fails", () => {
    const originalRoot = createRoot();
    const occupiedRoot = createRoot();
    const owner = new DataRootLock();
    const occupied = new DataRootLock();
    const challenger = new DataRootLock();

    owner.acquire(originalRoot);
    occupied.acquire(occupiedRoot);
    expect(() => owner.acquire(occupiedRoot)).toThrow(DataRootInUseError);
    expect(() => challenger.acquire(originalRoot)).toThrow(DataRootInUseError);

    owner.release();
    occupied.release();
  });
});
