import { lstat, mkdir, open, readFile, readdir, rename, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { AppManagerError } from "./errors/profile/app-manager-error.js";
import { delay, deriveAppId, isNodeError, toAppProfileSummary } from "./app-profile-manager-utils.js";
import {
  APP_PROFILE_SCHEMA_VERSION,
  AppIdSchema,
  AppProfileManifestSchema,
  AppProfileSchema,
  CreateAppProfileInputSchema,
  UpsertAutomationBindingInputSchema,
  UpsertAutomationHostInputSchema,
  UpdateAppProfileInputSchema,
  type AppProfile,
  type AppProfileListEntry,
  type CreateAppProfileInput,
  type UpsertAutomationBindingInput,
  type UpsertAutomationHostInput,
  type UpdateAppProfileInput,
} from "./types/profile-types.js";
import type { AppProfileManagerOptions, ResolvedAppProfile } from "./types/app-profile-manager-types.js";

/** Owns validated local app-profile persistence and directory isolation. */
export class AppProfileManager {
  readonly appsDirectory: string;
  private readonly defaultRelayUrl: string;
  private readonly now: () => Date;
  private readonly lockRetryCount: number;
  private readonly lockRetryDelayMs: number;

  constructor(options: AppProfileManagerOptions = {}) {
    const mrpHome = path.resolve(options.mrpHome ?? path.join(os.homedir(), ".mrp"));
    this.appsDirectory = path.join(mrpHome, "apps");
    this.defaultRelayUrl = options.defaultRelayUrl ?? "http://127.0.0.1:47821";
    this.now = options.now ?? (() => new Date());
    this.lockRetryCount = options.lockRetryCount ?? 50;
    this.lockRetryDelayMs = options.lockRetryDelayMs ?? 10;
  }

  /** Lists valid profiles and reports invalid entries without hiding them. */
  public async listAppProfiles(): Promise<AppProfileListEntry[]> {
    await this.ensureAppsDirectory();
    const entries = await readdir(this.appsDirectory, { withFileTypes: true });
    const appDirectories = entries
      .filter((entry) => entry.isDirectory() || entry.isSymbolicLink())
      .sort((left, right) => left.name.localeCompare(right.name));

    return Promise.all(
      appDirectories.map(async (entry): Promise<AppProfileListEntry> => {
        const parsedId = AppIdSchema.safeParse(entry.name);
        if (!parsedId.success) {
          return {
            status: "invalid",
            appId: entry.name,
            code: "invalid_manifest",
            message: "Profile directory has an invalid app ID",
          };
        }
        try {
          const profile = await this.getAppProfile(parsedId.data);
          return { status: "ready", app: toAppProfileSummary(profile) };
        } catch (error) {
          return {
            status: "invalid",
            appId: parsedId.data,
            code: "invalid_manifest",
            message: error instanceof AppManagerError ? error.message : "Profile manifest could not be read",
          };
        }
      }),
    );
  }

  /** Loads and validates one app profile manifest. */
  public async getAppProfile(appId: string): Promise<AppProfile> {
    const appDirectory = this.appDirectory(appId);
    await this.assertProfileDirectory(appDirectory, appId);
    const manifestPath = path.join(appDirectory, "app.json");
    try {
      const manifestStat = await lstat(manifestPath);
      if (!manifestStat.isFile() || manifestStat.isSymbolicLink()) {
        throw new AppManagerError(`App profile '${appId}' has an invalid manifest`, "invalid_manifest");
      }
      const rawManifest: unknown = JSON.parse(await readFile(manifestPath, "utf8"));
      const parsed = AppProfileManifestSchema.safeParse(rawManifest);
      if (!parsed.success || parsed.data.appId !== appId) {
        throw new AppManagerError(`App profile '${appId}' has an invalid manifest`, "invalid_manifest");
      }
      return parsed.data;
    } catch (error) {
      if (error instanceof AppManagerError) {
        throw error;
      }
      throw new AppManagerError(`App profile '${appId}' has an invalid manifest`, "invalid_manifest", { cause: error });
    }
  }

  /** Resolves a profile and its validated managed directories. */
  public async resolveAppProfile(appId: string): Promise<ResolvedAppProfile> {
    const profile = await this.getAppProfile(appId);
    const appDirectory = this.appDirectory(appId);
    const appearanceDirectory = path.join(appDirectory, "appearance");
    const stateDirectory = path.join(appDirectory, "state");
    await Promise.all([
      this.assertManagedDirectory(appearanceDirectory, appId, "appearance"),
      this.assertManagedDirectory(stateDirectory, appId, "state"),
    ]);
    return {
      profile,
      paths: {
        appDirectory,
        manifestPath: path.join(appDirectory, "app.json"),
        appearanceDirectory,
        stateDirectory,
      },
    };
  }

  /** Creates one isolated app profile with an atomic manifest. */
  public async createAppProfile(input: CreateAppProfileInput): Promise<AppProfile> {
    const parsed = CreateAppProfileInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppManagerError("App profile input is invalid", "invalid_profile");
    }
    const appId = parsed.data.appId ?? deriveAppId(parsed.data.displayName);
    const timestamp = this.now().toISOString();
    const sceneId = parsed.data.sceneId ?? `scene.${appId}`;
    const profileResult = AppProfileSchema.safeParse({
      schemaVersion: APP_PROFILE_SCHEMA_VERSION,
      appId,
      displayName: parsed.data.displayName,
      ...(parsed.data.purpose ? { purpose: parsed.data.purpose } : {}),
      consumerTarget: parsed.data.consumerTarget,
      connection: {
        relayUrl: parsed.data.relayUrl ?? this.defaultRelayUrl,
        ...(parsed.data.credentialRef ? { credentialRef: parsed.data.credentialRef } : {}),
      },
      scenes: {
        primarySceneId: sceneId,
        sceneIds: [sceneId],
      },
      window: { initialSize: parsed.data.initialSize },
      appearance: {
        ...(parsed.data.themeId ? { themeId: parsed.data.themeId } : {}),
      },
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    if (!profileResult.success) {
      throw new AppManagerError("App profile input is invalid", "invalid_profile");
    }
    const profile = profileResult.data;

    const appDirectory = this.appDirectory(appId);
    await this.ensureAppsDirectory();
    try {
      await mkdir(appDirectory, { mode: 0o700 });
    } catch (error) {
      if (isNodeError(error, "EEXIST")) {
        throw new AppManagerError(`App profile '${appId}' already exists`, "app_exists");
      }
      throw new AppManagerError("App profile directory could not be created", "storage_error", {
        cause: error,
      });
    }

    try {
      await Promise.all([
        mkdir(path.join(appDirectory, "appearance"), { mode: 0o700 }),
        mkdir(path.join(appDirectory, "state"), { mode: 0o700 }),
      ]);
      await this.writeManifest(appDirectory, profile);
      return profile;
    } catch (error) {
      await rm(appDirectory, { recursive: true, force: true });
      if (error instanceof AppManagerError) {
        throw error;
      }
      throw new AppManagerError("App profile could not be persisted", "storage_error", {
        cause: error,
      });
    }
  }

  /** Updates one app profile while holding its per-profile lock. */
  public async updateAppProfile(input: UpdateAppProfileInput): Promise<AppProfile> {
    const parsed = UpdateAppProfileInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppManagerError("App profile update is invalid", "invalid_profile");
    }
    const appDirectory = this.appDirectory(parsed.data.appId);

    return this.withProfileLock(appDirectory, parsed.data.appId, async () => {
      const current = await this.getAppProfile(parsed.data.appId);
      const sceneIds = parsed.data.sceneIds ?? current.scenes.sceneIds;
      const primarySceneId = parsed.data.primarySceneId ?? current.scenes.primarySceneId;
      const updated = AppProfileSchema.safeParse({
        ...current,
        ...(parsed.data.displayName ? { displayName: parsed.data.displayName } : {}),
        ...(parsed.data.purpose === null
          ? { purpose: undefined }
          : parsed.data.purpose
            ? { purpose: parsed.data.purpose }
            : {}),
        ...(parsed.data.consumerTarget ? { consumerTarget: parsed.data.consumerTarget } : {}),
        connection: {
          ...current.connection,
          ...(parsed.data.relayUrl ? { relayUrl: parsed.data.relayUrl } : {}),
          ...(parsed.data.credentialRef === null
            ? { credentialRef: undefined }
            : parsed.data.credentialRef
              ? { credentialRef: parsed.data.credentialRef }
              : {}),
        },
        scenes: { primarySceneId, sceneIds },
        window: {
          initialSize: parsed.data.initialSize ?? current.window.initialSize,
        },
        appearance: {
          ...current.appearance,
          ...(parsed.data.themeId === null
            ? { themeId: undefined }
            : parsed.data.themeId
              ? { themeId: parsed.data.themeId }
              : {}),
        },
        updatedAt: this.now().toISOString(),
      });
      if (!updated.success) {
        throw new AppManagerError("App profile update is invalid", "invalid_profile");
      }
      await this.writeManifest(appDirectory, updated.data);
      return updated.data;
    });
  }

  /** Creates or replaces one host connection while preserving all bindings. */
  public async upsertAutomationHost(input: UpsertAutomationHostInput): Promise<AppProfile> {
    const parsed = UpsertAutomationHostInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppManagerError("Automation host input is invalid", "invalid_profile");
    }

    const appDirectory = this.appDirectory(parsed.data.appId);
    return this.withProfileLock(appDirectory, parsed.data.appId, async () => {
      const current = await this.getAppProfile(parsed.data.appId);
      const currentHosts = current.automation?.hosts ?? [];
      const existingIndex = currentHosts.findIndex((host) => host.hostId === parsed.data.host.hostId);
      const existingHost = existingIndex >= 0 ? currentHosts[existingIndex] : undefined;

      if (existingHost && existingHost.type !== parsed.data.host.type) {
        throw new AppManagerError(
          `Automation host '${parsed.data.host.hostId}' cannot change type`,
          "automation_host_type_mismatch",
        );
      }

      const hosts =
        existingIndex >= 0
          ? currentHosts.map((host, index) => (index === existingIndex ? parsed.data.host : host))
          : [...currentHosts, parsed.data.host];
      const updated = AppProfileSchema.safeParse({
        ...current,
        automation: {
          hosts,
          bindings: current.automation?.bindings ?? [],
        },
        updatedAt: this.now().toISOString(),
      });
      if (!updated.success) {
        throw new AppManagerError("Automation host update is invalid", "invalid_profile");
      }
      await this.writeManifest(appDirectory, updated.data);
      return updated.data;
    });
  }

  /** Creates or replaces one producer binding while preserving all host connections. */
  public async upsertAutomationBinding(input: UpsertAutomationBindingInput): Promise<AppProfile> {
    const parsed = UpsertAutomationBindingInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppManagerError("Automation binding input is invalid", "invalid_profile");
    }

    const appDirectory = this.appDirectory(parsed.data.appId);
    return this.withProfileLock(appDirectory, parsed.data.appId, async () => {
      const current = await this.getAppProfile(parsed.data.appId);
      if (!current.automation?.hosts.some((host) => host.hostId === parsed.data.binding.hostId)) {
        throw new AppManagerError(
          `Automation host '${parsed.data.binding.hostId}' is not configured`,
          "automation_host_not_configured",
        );
      }

      const currentBindings = current.automation.bindings;
      const existingIndex = currentBindings.findIndex(
        (binding) => binding.producerId === parsed.data.binding.producerId,
      );
      const bindings =
        existingIndex >= 0
          ? currentBindings.map((binding, index) => (index === existingIndex ? parsed.data.binding : binding))
          : [...currentBindings, parsed.data.binding];
      const updated = AppProfileSchema.safeParse({
        ...current,
        automation: {
          hosts: current.automation.hosts,
          bindings,
        },
        updatedAt: this.now().toISOString(),
      });
      if (!updated.success) {
        throw new AppManagerError("Automation binding update is invalid", "invalid_profile");
      }
      await this.writeManifest(appDirectory, updated.data);
      return updated.data;
    });
  }

  private appDirectory(appId: string): string {
    const parsed = AppIdSchema.safeParse(appId);
    if (!parsed.success) {
      throw new AppManagerError("App ID is invalid", "invalid_app_id");
    }
    return path.join(this.appsDirectory, parsed.data);
  }

  private async ensureAppsDirectory(): Promise<void> {
    try {
      await mkdir(this.appsDirectory, { recursive: true, mode: 0o700 });
    } catch (error) {
      throw new AppManagerError("MRP app directory could not be created", "storage_error", {
        cause: error,
      });
    }
  }

  private async assertProfileDirectory(appDirectory: string, appId: string): Promise<void> {
    try {
      const directoryStat = await lstat(appDirectory);
      if (!directoryStat.isDirectory() || directoryStat.isSymbolicLink()) {
        throw new AppManagerError(`App profile '${appId}' has an invalid directory`, "invalid_manifest");
      }
    } catch (error) {
      if (error instanceof AppManagerError) {
        throw error;
      }
      if (isNodeError(error, "ENOENT")) {
        throw new AppManagerError(`App profile '${appId}' was not found`, "app_not_found");
      }
      throw new AppManagerError("App profile directory could not be read", "storage_error", {
        cause: error,
      });
    }
  }

  private async assertManagedDirectory(directory: string, appId: string, label: "appearance" | "state"): Promise<void> {
    try {
      const directoryStat = await lstat(directory);
      if (!directoryStat.isDirectory() || directoryStat.isSymbolicLink()) {
        throw new AppManagerError(`App profile '${appId}' has an invalid ${label} directory`, "invalid_manifest");
      }
    } catch (error) {
      if (error instanceof AppManagerError) {
        throw error;
      }
      throw new AppManagerError(`App profile '${appId}' has an invalid ${label} directory`, "invalid_manifest", {
        cause: error,
      });
    }
  }

  private async writeManifest(appDirectory: string, profile: AppProfile): Promise<void> {
    const manifestPath = path.join(appDirectory, "app.json");
    const temporaryPath = path.join(appDirectory, `.app.json.${process.pid}.${Date.now()}.tmp`);
    const handle = await open(temporaryPath, "wx", 0o600);
    try {
      await handle.writeFile(`${JSON.stringify(profile, null, 2)}\n`, "utf8");
      await handle.sync();
    } catch (error) {
      await handle.close().catch(() => undefined);
      await rm(temporaryPath, { force: true });
      throw error;
    }
    await handle.close();
    try {
      await rename(temporaryPath, manifestPath);
    } catch (error) {
      await rm(temporaryPath, { force: true });
      throw error;
    }
  }

  private async withProfileLock<T>(appDirectory: string, appId: string, action: () => Promise<T>): Promise<T> {
    await this.assertProfileDirectory(appDirectory, appId);
    const lockPath = path.join(appDirectory, ".app.lock");
    let handle: Awaited<ReturnType<typeof open>> | undefined;
    for (let attempt = 0; attempt <= this.lockRetryCount; attempt += 1) {
      try {
        handle = await open(lockPath, "wx", 0o600);
        break;
      } catch (error) {
        if (!isNodeError(error, "EEXIST")) {
          throw new AppManagerError("App profile lock could not be acquired", "storage_error", {
            cause: error,
          });
        }
        if (attempt === this.lockRetryCount) {
          throw new AppManagerError(`App profile '${appId}' is busy`, "lock_timeout");
        }
        await delay(this.lockRetryDelayMs);
      }
    }
    if (!handle) {
      throw new AppManagerError(`App profile '${appId}' is busy`, "lock_timeout");
    }
    try {
      return await action();
    } finally {
      await handle.close();
      await rm(lockPath, { force: true });
    }
  }
}
