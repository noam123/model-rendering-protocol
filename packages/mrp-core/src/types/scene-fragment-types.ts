import { z } from "zod";
import { SceneLayoutSchema, SceneStyleSchema, type SceneLayout, type SceneStyle } from "./message-types.js";
import {
  InteractionDescriptorSchema,
  SceneElementSchema,
  type InteractionDescriptor,
  type SceneElement,
} from "./primitive-types.js";
import { OperationalStatusSchema, type OperationalStatus } from "./status-types.js";

/** Authoritative shell shared by all fragments in a composite scene. */
export interface CompositeSceneConfiguration {
  appId: string;
  sceneId: string;
  label: string;
  layout: SceneLayout;
  style?: SceneStyle;
}

/** Atomic update for one producer-owned fragment. */
export interface SceneFragmentUpdate {
  fragmentId: string;
  producerId: string;
  label: string;
  interactions?: InteractionDescriptor[];
  dataAsOf?: string;
  elements?: SceneElement[];
  status?: OperationalStatus;
}

export interface UpsertSceneFragmentInput {
  scene: CompositeSceneConfiguration;
  fragment: SceneFragmentUpdate;
}

export interface SceneFragmentDeliveryReceipt {
  appId: string;
  sceneId: string;
  fragmentId: string;
  sequence: number;
  delivered: number;
}

/** Consumer-safe metadata describing one retained composite-scene fragment. */
export interface SceneFragmentDescriptor {
  fragmentId: string;
  producerId: string;
  label: string;
  elementIds: string[];
  interactions?: InteractionDescriptor[];
  version: number;
  lastPublishedAt: string;
  lastSuccessfulAt?: string;
  dataAsOf?: string;
  status?: OperationalStatus;
}

/** Relay inventory entry for administrative fragment management. */
export interface SceneFragmentInventoryEntry extends SceneFragmentDescriptor {
  appId: string;
  sceneId: string;
}

/** Receipt returned after canonical fragment deletion and scene recomposition. */
export interface DeleteSceneFragmentReceipt {
  appId: string;
  sceneId: string;
  fragmentId: string;
  sequence: number;
  delivered: number;
}

export const UpsertSceneFragmentInputSchema = z
  .object({
    scene: z
      .object({
        appId: z
          .string()
          .min(1)
          .max(64)
          .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
        sceneId: z.string().min(1),
        label: z.string().min(1),
        layout: SceneLayoutSchema,
        style: SceneStyleSchema.optional(),
      })
      .strict(),
    fragment: z
      .object({
        fragmentId: z.string().min(1),
        producerId: z.string().min(1),
        label: z.string().min(1),
        interactions: z.array(InteractionDescriptorSchema).optional(),
        dataAsOf: z.string().datetime().optional(),
        elements: z.array(SceneElementSchema).optional(),
        status: OperationalStatusSchema.optional(),
      })
      .strict(),
  })
  .strict();
