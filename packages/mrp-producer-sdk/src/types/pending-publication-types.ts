import { UpsertSceneFragmentInputSchema } from "@mrp/core";
import type { UpsertSceneFragmentInput } from "@mrp/core";
import { z } from "zod";

export const PendingPublicationSchema = z
  .object({
    publicationId: z.string().uuid(),
    createdAt: z.string().datetime({ offset: true }),
    input: UpsertSceneFragmentInputSchema,
  })
  .strict();

export interface PendingPublication {
  publicationId: string;
  createdAt: string;
  input: UpsertSceneFragmentInput;
}

export interface PublicationOutboxOptions {
  mrpHome?: string;
}
