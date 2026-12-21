import {
  OperationalStatusSchema,
  SceneElementSchema,
  SceneLayoutSchema,
  SceneStyleSchema,
  InteractionDescriptorSchema,
  type InteractionDescriptor,
  type OperationalStatus,
  type SceneElement,
  type SceneLayout,
  type SceneStyle,
} from "@mrp/core";
import { z } from "zod";

export const RELAY_STATE_SCHEMA_VERSION = 1 as const;

export const RelayAppIdSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

export const StoredRelayFragmentSchema = z
  .object({
    fragmentId: z.string().min(1),
    producerId: z.string().min(1),
    label: z.string().min(1),
    interactions: z.array(InteractionDescriptorSchema).optional(),
    dataAsOf: z.string().datetime().optional(),
    elements: z.array(SceneElementSchema),
    status: OperationalStatusSchema.optional(),
    lastSuccessfulAt: z.string().datetime().optional(),
    version: z.number().int().positive(),
    lastPublishedAt: z.string().datetime(),
  })
  .strict();

export const StoredRelaySceneSchema = z
  .object({
    sceneId: z.string().min(1).max(128),
    label: z.string().min(1),
    updatedAt: z.string().datetime(),
    layout: SceneLayoutSchema,
    style: SceneStyleSchema.optional(),
    fragments: z.array(StoredRelayFragmentSchema),
  })
  .strict()
  .superRefine((scene, context) => {
    const fragmentIds = new Set<string>();
    for (const [index, fragment] of scene.fragments.entries()) {
      if (fragmentIds.has(fragment.fragmentId)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["fragments", index, "fragmentId"],
          message: `duplicate fragmentId '${fragment.fragmentId}'`,
        });
      }
      fragmentIds.add(fragment.fragmentId);
    }
  });

export const StoredRelayAppSchema = z
  .object({
    schemaVersion: z.literal(RELAY_STATE_SCHEMA_VERSION),
    appId: RelayAppIdSchema,
    scenes: z.array(StoredRelaySceneSchema),
  })
  .strict()
  .superRefine((app, context) => {
    const sceneIds = new Set<string>();
    for (const [index, scene] of app.scenes.entries()) {
      if (sceneIds.has(scene.sceneId)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["scenes", index, "sceneId"],
          message: `duplicate sceneId '${scene.sceneId}'`,
        });
      }
      sceneIds.add(scene.sceneId);
    }
  });

export interface StoredRelayFragment {
  fragmentId: string;
  producerId: string;
  label: string;
  interactions?: InteractionDescriptor[];
  dataAsOf?: string;
  elements: SceneElement[];
  status?: OperationalStatus;
  lastSuccessfulAt?: string;
  version: number;
  lastPublishedAt: string;
}

export interface StoredRelayScene {
  sceneId: string;
  label: string;
  updatedAt: string;
  layout: SceneLayout;
  style?: SceneStyle;
  fragments: StoredRelayFragment[];
}

export interface StoredRelayApp {
  schemaVersion: typeof RELAY_STATE_SCHEMA_VERSION;
  appId: string;
  scenes: StoredRelayScene[];
}

/** Persistence boundary for the relay's latest canonical app state. */
export interface RelayStateStore {
  loadApps(): Promise<StoredRelayApp[]>;
  commitApp(app: StoredRelayApp): Promise<void>;
  close?(): Promise<void>;
}
