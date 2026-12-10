import { z } from "zod";

export const APP_PROFILE_SCHEMA_VERSION = 1 as const;

export const AppIdSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "appId must contain only lowercase letters, numbers, and single hyphen separators",
  );

export const ConsumerTargetSchema = z.literal("mrp-desktop");
export const WindowSizeSchema = z.enum(["small", "medium", "large"]);

const RelayUrlSchema = z
  .string()
  .url()
  .refine((value) => {
    const protocol = new URL(value).protocol;
    return ["http:", "https:", "ws:", "wss:"].includes(protocol);
  }, "relayUrl must use http, https, ws, or wss")
  .refine((value) => {
    const url = new URL(value);
    return url.username.length === 0 && url.password.length === 0;
  }, "relayUrl must not contain plaintext credentials");

const SceneIdSchema = z.string().min(1).max(128);
const CredentialRefSchema = z
  .string()
  .trim()
  .min(1)
  .max(256)
  .regex(/^[a-z][a-z0-9+.-]*:\/\/\S+$/i, "credentialRef must be an opaque credential-store URI");

export const AppProfileSchema = z
  .object({
    schemaVersion: z.literal(APP_PROFILE_SCHEMA_VERSION),
    appId: AppIdSchema,
    displayName: z.string().trim().min(1).max(100),
    purpose: z.string().trim().min(1).max(500).optional(),
    consumerTarget: ConsumerTargetSchema,
    connection: z.object({
      relayUrl: RelayUrlSchema,
      credentialRef: CredentialRefSchema.optional(),
    }),
    scenes: z.object({
      primarySceneId: SceneIdSchema,
      sceneIds: z.array(SceneIdSchema).min(1),
    }),
    window: z.object({
      initialSize: WindowSizeSchema,
    }),
    appearance: z.object({
      themeId: z.string().trim().min(1).max(100).optional(),
    }),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
  })
  .strict()
  .superRefine((profile, context) => {
    if (!profile.scenes.sceneIds.includes(profile.scenes.primarySceneId)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["scenes", "primarySceneId"],
        message: "primarySceneId must be included in sceneIds",
      });
    }
    if (new Set(profile.scenes.sceneIds).size !== profile.scenes.sceneIds.length) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["scenes", "sceneIds"],
        message: "sceneIds must not contain duplicates",
      });
    }
  });

export const CreateAppProfileInputSchema = z.object({
  appId: AppIdSchema.optional(),
  displayName: z.string().trim().min(1).max(100),
  purpose: z.string().trim().min(1).max(500).optional(),
  consumerTarget: ConsumerTargetSchema.default("mrp-desktop"),
  relayUrl: RelayUrlSchema.optional(),
  credentialRef: CredentialRefSchema.optional(),
  sceneId: SceneIdSchema.optional(),
  initialSize: WindowSizeSchema.default("medium"),
  themeId: z.string().trim().min(1).max(100).optional(),
});

export const UpdateAppProfileInputSchema = z.object({
  appId: AppIdSchema,
  displayName: z.string().trim().min(1).max(100).optional(),
  purpose: z.string().trim().min(1).max(500).nullable().optional(),
  consumerTarget: ConsumerTargetSchema.optional(),
  relayUrl: RelayUrlSchema.optional(),
  credentialRef: CredentialRefSchema.nullable().optional(),
  sceneIds: z.array(SceneIdSchema).min(1).optional(),
  primarySceneId: SceneIdSchema.optional(),
  initialSize: WindowSizeSchema.optional(),
  themeId: z.string().trim().min(1).max(100).nullable().optional(),
});

export type AppProfile = z.infer<typeof AppProfileSchema>;
export type CreateAppProfileInput = z.input<typeof CreateAppProfileInputSchema>;
export type UpdateAppProfileInput = z.input<typeof UpdateAppProfileInputSchema>;

export interface AppProfileSummary {
  appId: string;
  displayName: string;
  consumerTarget: "mrp-desktop";
  relayUrl: string;
  primarySceneId: string;
  sceneIds: string[];
  initialSize: "small" | "medium" | "large";
  themeId?: string;
}

export type AppProfileListEntry =
  | { status: "ready"; app: AppProfileSummary }
  | { status: "invalid"; appId: string; code: "invalid_manifest"; message: string };
