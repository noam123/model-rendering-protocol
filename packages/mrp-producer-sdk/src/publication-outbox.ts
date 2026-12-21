import { randomUUID } from "node:crypto";
import { lstat, mkdir, open, readFile, readdir, rename, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { UpsertSceneFragmentInputSchema } from "@mrp/core";
import type { UpsertSceneFragmentInput } from "@mrp/core";
import { encodePublicationPathSegment, withPublicationLock } from "./publication-outbox-utils.js";
import {
  PendingPublicationSchema,
  type PendingPublication,
  type PublicationOutboxOptions,
} from "./types/pending-publication-types.js";

/** Stores one latest undelivered publication per app, scene, and fragment. */
export class PublicationOutbox {
  private readonly outboxDirectory: string;

  constructor(options: PublicationOutboxOptions = {}) {
    const mrpHome = path.resolve(options.mrpHome ?? path.join(os.homedir(), ".mrp"));
    this.outboxDirectory = path.join(mrpHome, "publication-outbox");
  }

  /** Atomically replaces the pending publication for one fragment. */
  async retainLatest(rawInput: UpsertSceneFragmentInput): Promise<PendingPublication> {
    const input = UpsertSceneFragmentInputSchema.parse(rawInput) as UpsertSceneFragmentInput;
    const pending: PendingPublication = {
      publicationId: randomUUID(),
      createdAt: new Date().toISOString(),
      input,
    };
    const fragmentDirectory = this.fragmentDirectory(input.scene.appId, input.scene.sceneId, input.fragment.fragmentId);
    await this.ensureDirectory(fragmentDirectory);
    await withPublicationLock(path.join(fragmentDirectory, ".lock"), async () => {
      const pendingPath = path.join(fragmentDirectory, "pending.json");
      const temporaryPath = path.join(fragmentDirectory, `.pending.json.${process.pid}.${randomUUID()}.tmp`);
      const handle = await open(temporaryPath, "wx", 0o600);
      try {
        await handle.writeFile(`${JSON.stringify(pending, null, 2)}\n`, "utf8");
        await handle.sync();
      } finally {
        await handle.close();
      }
      await rename(temporaryPath, pendingPath);
      await this.syncDirectory(fragmentDirectory);
    });
    return pending;
  }

  /** Returns one validated pending publication, or undefined when none exists. */
  async get(appId: string, sceneId: string, fragmentId: string): Promise<PendingPublication | undefined> {
    return this.readPending(this.fragmentDirectory(appId, sceneId, fragmentId));
  }

  /** Discovers every validated pending publication in stable path order. */
  async list(): Promise<PendingPublication[]> {
    await this.ensureDirectory(this.outboxDirectory);
    const pendingPaths = await this.collectPendingPaths(this.outboxDirectory);
    const pending = await Promise.all(pendingPaths.map((pendingPath) => this.readPendingPath(pendingPath)));
    return pending.sort(
      (left, right) =>
        left.input.scene.appId.localeCompare(right.input.scene.appId) ||
        left.input.scene.sceneId.localeCompare(right.input.scene.sceneId) ||
        left.input.fragment.fragmentId.localeCompare(right.input.fragment.fragmentId),
    );
  }

  /** Removes the pending file only when it is still the exact delivered publication. */
  async removeDelivered(delivered: PendingPublication): Promise<boolean> {
    const { appId, sceneId } = delivered.input.scene;
    const { fragmentId } = delivered.input.fragment;
    const fragmentDirectory = this.fragmentDirectory(appId, sceneId, fragmentId);
    await this.ensureDirectory(fragmentDirectory);
    return withPublicationLock(path.join(fragmentDirectory, ".lock"), async () => {
      const current = await this.readPending(fragmentDirectory);
      if (!current || current.publicationId !== delivered.publicationId) {
        return false;
      }
      await rm(path.join(fragmentDirectory, "pending.json"), { force: true });
      await this.syncDirectory(fragmentDirectory);
      return true;
    });
  }

  private fragmentDirectory(appId: string, sceneId: string, fragmentId: string): string {
    return path.join(
      this.outboxDirectory,
      "apps",
      encodePublicationPathSegment(appId),
      "scenes",
      encodePublicationPathSegment(sceneId),
      "fragments",
      encodePublicationPathSegment(fragmentId),
    );
  }

  private async collectPendingPaths(directory: string): Promise<string[]> {
    const entries = await readdir(directory, { withFileTypes: true });
    const pendingPaths: string[] = [];
    for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name))) {
      if (entry.name === ".DS_Store" || entry.name === ".lock" || entry.name.endsWith(".tmp")) {
        continue;
      }
      const entryPath = path.join(directory, entry.name);
      if (entry.isSymbolicLink()) {
        throw new Error(`publication outbox contains symbolic link '${entryPath}'`);
      }
      if (entry.isDirectory()) {
        pendingPaths.push(...(await this.collectPendingPaths(entryPath)));
        continue;
      }
      if (entry.isFile() && entry.name === "pending.json") {
        pendingPaths.push(entryPath);
        continue;
      }
      throw new Error(`publication outbox contains invalid entry '${entryPath}'`);
    }
    return pendingPaths;
  }

  private async readPending(fragmentDirectory: string): Promise<PendingPublication | undefined> {
    const pendingPath = path.join(fragmentDirectory, "pending.json");
    try {
      return await this.readPendingPath(pendingPath);
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "ENOENT") {
        return undefined;
      }
      throw error;
    }
  }

  private async readPendingPath(pendingPath: string): Promise<PendingPublication> {
    const pendingStat = await lstat(pendingPath);
    if (!pendingStat.isFile() || pendingStat.isSymbolicLink()) {
      throw new Error(`pending publication '${pendingPath}' is not a regular file`);
    }
    return PendingPublicationSchema.parse(JSON.parse(await readFile(pendingPath, "utf8"))) as PendingPublication;
  }

  private async ensureDirectory(directory: string): Promise<void> {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    const directoryStat = await lstat(directory);
    if (!directoryStat.isDirectory() || directoryStat.isSymbolicLink()) {
      throw new Error(`publication outbox path '${directory}' is not a regular directory`);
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
