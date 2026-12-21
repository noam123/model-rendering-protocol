import { z } from "zod";

export const AutomationRunPayloadSchema = z
  .object({
    reason: z.literal("manual").optional(),
  })
  .strict();
