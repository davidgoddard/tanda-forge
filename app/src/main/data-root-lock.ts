import Database from "better-sqlite3";
import os from "os";
import path from "path";

const LOCK_DATABASE_NAME = ".tanda-forge-instance-lock.db";

export class DataRootInUseError extends Error {
  constructor(readonly dataRoot: string) {
    super(`The Tanda Forge data location is already in use: ${dataRoot}`);
    this.name = "DataRootInUseError";
  }
}

export class DataRootLock {
  private database: Database.Database | null = null;
  private dataRoot: string | null = null;

  acquire(dataRoot: string) {
    const resolvedRoot = path.resolve(dataRoot);
    if (this.database && this.dataRoot === resolvedRoot) {
      return;
    }

    let candidate: Database.Database | null = null;
    try {
      candidate = new Database(path.join(resolvedRoot, LOCK_DATABASE_NAME), {
        timeout: 250,
      });
      candidate.pragma("journal_mode = DELETE");
      candidate.exec(`
        create table if not exists owner (
          singleton integer primary key check (singleton = 1),
          hostname text not null,
          pid integer not null,
          started_at text not null
        );
        begin exclusive;
      `);
      candidate.prepare(`
        insert into owner (singleton, hostname, pid, started_at)
        values (1, ?, ?, ?)
        on conflict(singleton) do update set
          hostname = excluded.hostname,
          pid = excluded.pid,
          started_at = excluded.started_at
      `).run(os.hostname(), process.pid, new Date().toISOString());
    } catch (error) {
      candidate?.close();
      if ((error as { code?: string }).code === "SQLITE_BUSY") {
        throw new DataRootInUseError(resolvedRoot);
      }
      throw error;
    }

    this.release();
    this.database = candidate;
    this.dataRoot = resolvedRoot;
  }

  release() {
    if (!this.database) {
      return;
    }
    try {
      this.database.exec("rollback");
    } finally {
      this.database.close();
      this.database = null;
      this.dataRoot = null;
    }
  }
}
