import { randomUUID } from "node:crypto";
import { lstat, mkdir, open, readFile, readdir, rename, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { RelayStateStorageError } from "../errors/storage/relay-state-storage-error.js";
import type { JsonSnapshotRelayStateStoreOptions } from "../types/storage-types.js";
import {
  RelayAppIdSchema,
  StoredRelayAppSchema,
  type RelayStateStore,
  type StoredRelayApp,
} from "../types/relay-state-types.js";
import { isNodeError } from "./relay-state-utils.js";
import { replaceWindowsSnapshot } from "./windows-snapshot-replace.js";

export class JsonSnapshotRelayStateStore implements RelayStateStore {
  private readonly appsDirectory: string;

  constructor(options: JsonSnapshotRelayStateStoreOptions = {}) {
    const mrpHome = path.resolve(options.mrpHome ?? path.join(os.homedir(), ".mrp"));
    this.appsDirectory = path.join(mrpHome, "relay", "apps");
  }

  /** Loads and validates every app snapshot before the relay accepts traffic. */
  public async loadApps(): Promise<StoredRelayApp[]> {
    try {
      await this.ensureDirectory(this.appsDirectory);
      const entries = await readdir(this.appsDirectory, { withFileTypes: true });
      const apps: StoredRelayApp[] = [];
      for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name))) {
        if (entry.name === ".DS_Store") {
          continue;
        }
        if (!entry.isDirectory() || entry.isSymbolicLink()) {
          throw new RelayStateStorageError(`relay storage contains invalid app entry '${entry.name}'`);
        }
        RelayAppIdSchema.parse(entry.name);
        const appDirectory = path.join(this.appsDirectory, entry.name);
        await this.assertDirectory(appDirectory);
        const snapshotPath = path.join(appDirectory, "snapshot.json");
        try {
          const snapshotStat = await lstat(snapshotPath);
          if (!snapshotStat.isFile() || snapshotStat.isSymbolicLink()) {
            throw new RelayStateStorageError(`relay snapshot for app '${entry.name}' is not a regular file`);
          }
        } catch (error) {
          if (isNodeError(error, "ENOENT")) {
            continue;
          }
          throw error;
        }
        const parsed = StoredRelayAppSchema.parse(JSON.parse(await readFile(snapshotPath, "utf8"))) as StoredRelayApp;
        if (parsed.appId !== entry.name) {
          throw new RelayStateStorageError(
            `relay snapshot appId '${parsed.appId}' does not match directory '${entry.name}'`,
          );
        }
        apps.push(parsed);
      }
      return apps;
    } catch (error) {
      if (error instanceof RelayStateStorageError) {
        throw error;
      }
      throw new RelayStateStorageError("relay snapshots could not be loaded", {
        cause: error,
      });
    }
  }

  /** Atomically replaces one app snapshot and flushes its directory entries. */
  public async commitApp(app: StoredRelayApp): Promise<void> {
    const validated = StoredRelayAppSchema.parse(app) as StoredRelayApp;
    const appDirectory = path.join(this.appsDirectory, validated.appId);
    const snapshotPath = path.join(appDirectory, "snapshot.json");
    const temporaryPath = path.join(appDirectory, `.snapshot.json.${process.pid}.${randomUUID()}.tmp`);
    let renamed = false;

    try {
      await this.ensureDirectory(this.appsDirectory);
      await this.ensureDirectory(appDirectory);
      const handle = await open(temporaryPath, "wx", 0o600);
      try {
        await handle.writeFile(`${JSON.stringify(validated, null, 2)}\n`, "utf8");
        await handle.sync();
      } finally {
        await handle.close();
      }
      if (process.platform === "win32") {
        try {
          await replaceWindowsSnapshot(temporaryPath, snapshotPath);
          renamed = true;
        } catch (error) {
          try {
            await lstat(temporaryPath);
          } catch (statError) {
            renamed = true;
            if (!isNodeError(statError, "ENOENT")) {
              throw statError;
            }
          }
          throw error;
        }
      } else {
        await rename(temporaryPath, snapshotPath);
        renamed = true;
        await this.syncDirectory(appDirectory);
        await this.syncDirectory(this.appsDirectory);
      }
    } catch (error) {
      await rm(temporaryPath, { force: true }).catch(() => undefined);
      if (error instanceof RelayStateStorageError) {
        throw error;
      }
      throw new RelayStateStorageError(`relay snapshot for app '${validated.appId}' could not be committed`, {
        cause: error,
        commitOutcome: renamed ? "uncertain" : "not_committed",
      });
    }
  }

  private async ensureDirectory(directory: string): Promise<void> {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    await this.assertDirectory(directory);
  }

  private async assertDirectory(directory: string): Promise<void> {
    const directoryStat = await lstat(directory);
    if (!directoryStat.isDirectory() || directoryStat.isSymbolicLink()) {
      throw new RelayStateStorageError(`relay storage path '${directory}' is not a regular directory`);
    }
  }

  private async syncDirectory(directory: string): Promise<void> {
    const handle = await open(directory, "r");
    try {
      await handle.sync();
    } finally {
      await handle.close();
    }
  }
}
