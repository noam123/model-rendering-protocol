import { z } from "zod";

/** Availability states shared by scenes and elements. */
export type OperationalState = "loading" | "ready" | "degraded" | "error";

export interface OperationalStatus {
  /** Producer-reported availability of the data backing a scene or element. */
  state: OperationalState;
  /** Short, user-facing description of the current state. */
  message?: string;
  /** Optional sanitized root cause and expected recovery. */
  detail?: string;
  /** Stable producer-defined code for diagnostics or consumer affordances. */
  code?: string;
  /** Timestamp of the last successful data publication when retained data is stale. */
  lastSuccessfulAt?: string;
  observedAt?: string;
  retryable?: boolean;
}

export const OperationalStatusSchema = z.object({
  state: z.enum(["loading", "ready", "degraded", "error"]),
  message: z.string().min(1).optional(),
  detail: z.string().min(1).optional(),
  code: z.string().min(1).optional(),
  lastSuccessfulAt: z.string().datetime().optional(),
  observedAt: z.string().datetime().optional(),
  retryable: z.boolean().optional(),
});
