import { z } from "zod";

export const APP_PROFILE_SCHEMA_VERSION = 2 as const;
const LEGACY_APP_PROFILE_SCHEMA_VERSION = 1 as const;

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
export const CredentialRefSchema = z
  .string()
  .trim()
  .min(1)
  .max(256)
  .regex(/^[a-z][a-z0-9+.-]*:\/\/\S+$/i, "credentialRef must be an opaque credential-store URI");

const ControllerExtensionIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .regex(
    /^[a-z0-9]+(?:[._-][a-z0-9]+)*$/,
    "extensionId must contain lowercase letters, numbers, dots, underscores, or hyphens",
  );

const GITHUB_COPILOT_AGENT_CONTROLLER_EXTENSION_ID = "mrp-github-copilot-agent-controller";
const LEGACY_GITHUB_COPILOT_AGENT_CONTROLLER_EXTENSION_IDS = new Set([
  "mrp-controller-extension",
  "mrp-copilot-controller-extension",
  "mrp-github-copilot-controller-extension",
]);

const AutomationActionSchema = z.string().trim().min(1).max(256);

export const AutomationHostIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .regex(
    /^[a-z0-9]+(?:[._-][a-z0-9]+)*$/,
    "hostId must contain lowercase letters, numbers, dots, underscores, or hyphens",
  );

export const AutomationBindingSchema = z
  .object({
    producerId: z.string().trim().min(1).max(256),
    hostId: AutomationHostIdSchema,
    automationId: z.string().trim().min(1).max(256),
    allowedActions: z.array(AutomationActionSchema).min(1),
  })
  .strict()
  .superRefine((binding, context) => {
    if (new Set(binding.allowedActions).size !== binding.allowedActions.length) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["allowedActions"],
        message: "allowedActions must not contain duplicates",
      });
    }
  });

export const GitHubCopilotAgentControllerSchema = z
  .object({
    agentControllerSessionId: z.string().uuid(),
    extensionId: ControllerExtensionIdSchema,
    credentialRef: CredentialRefSchema,
  })
  .strict()
  .transform((controller) => ({
    ...controller,
    extensionId: LEGACY_GITHUB_COPILOT_AGENT_CONTROLLER_EXTENSION_IDS.has(controller.extensionId)
      ? GITHUB_COPILOT_AGENT_CONTROLLER_EXTENSION_ID
      : controller.extensionId,
  }));

const LegacyGitHubCopilotAgentControllerSchema = z
  .object({
    sessionId: z.string().uuid(),
    extensionId: ControllerExtensionIdSchema,
    credentialRef: CredentialRefSchema,
  })
  .strict()
  .transform((controller) => ({
    agentControllerSessionId: controller.sessionId,
    extensionId: LEGACY_GITHUB_COPILOT_AGENT_CONTROLLER_EXTENSION_IDS.has(controller.extensionId)
      ? GITHUB_COPILOT_AGENT_CONTROLLER_EXTENSION_ID
      : controller.extensionId,
    credentialRef: controller.credentialRef,
  }));

export const GitHubCopilotAppAutomationHostSchema = z
  .object({
    hostId: AutomationHostIdSchema,
    type: z.literal("github-copilot-app"),
    agentController: GitHubCopilotAgentControllerSchema,
  })
  .strict();

const LegacyNamedGitHubCopilotAppAutomationHostSchema = z
  .object({
    hostId: AutomationHostIdSchema,
    type: z.literal("github-copilot-app"),
    controller: LegacyGitHubCopilotAgentControllerSchema,
  })
  .strict()
  .transform((host) => ({
    hostId: host.hostId,
    type: host.type,
    agentController: host.controller,
  }));

const LegacyGitHubCopilotAppAutomationHostSchema = z
  .object({
    hostId: AutomationHostIdSchema,
    type: z.literal("copilot-app"),
    controller: LegacyGitHubCopilotAgentControllerSchema,
  })
  .strict()
  .transform((host) => ({
    hostId: host.hostId,
    type: "github-copilot-app" as const,
    agentController: host.controller,
  }));

export const AutomationHostSchema = z.union([
  GitHubCopilotAppAutomationHostSchema,
  LegacyNamedGitHubCopilotAppAutomationHostSchema,
  LegacyGitHubCopilotAppAutomationHostSchema,
]);

export const AppAutomationConfigurationSchema = z
  .object({
    hosts: z.array(AutomationHostSchema).min(1),
    bindings: z.array(AutomationBindingSchema),
  })
  .strict()
  .superRefine((automation, context) => {
    const hostIds = new Set<string>();
    for (const [index, host] of automation.hosts.entries()) {
      if (hostIds.has(host.hostId)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["hosts", index, "hostId"],
          message: `duplicate hostId '${host.hostId}'`,
        });
      }
      hostIds.add(host.hostId);
    }

    const producerIds = new Set<string>();
    for (const [index, binding] of automation.bindings.entries()) {
      if (producerIds.has(binding.producerId)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["bindings", index, "producerId"],
          message: `duplicate producerId '${binding.producerId}'`,
        });
      }
      producerIds.add(binding.producerId);

      if (!hostIds.has(binding.hostId)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["bindings", index, "hostId"],
          message: `unknown hostId '${binding.hostId}'`,
        });
      }
    }
  });

export type AutomationBinding = z.infer<typeof AutomationBindingSchema>;
export type AutomationHost = z.infer<typeof AutomationHostSchema>;

export const UpsertAutomationHostInputSchema = z
  .object({
    appId: AppIdSchema,
    host: AutomationHostSchema,
  })
  .strict();

export const UpsertAutomationBindingInputSchema = z
  .object({
    appId: AppIdSchema,
    binding: AutomationBindingSchema,
  })
  .strict();

export type UpsertAutomationHostInput = z.input<typeof UpsertAutomationHostInputSchema>;
export type UpsertAutomationBindingInput = z.input<typeof UpsertAutomationBindingInputSchema>;

const AppProfileFields = {
  appId: AppIdSchema,
  displayName: z.string().trim().min(1).max(100),
  purpose: z.string().trim().min(1).max(500).optional(),
  consumerTarget: ConsumerTargetSchema,
  connection: z
    .object({
      relayUrl: RelayUrlSchema,
      credentialRef: CredentialRefSchema.optional(),
    })
    .strict(),
  scenes: z
    .object({
      primarySceneId: SceneIdSchema,
      sceneIds: z.array(SceneIdSchema).min(1),
    })
    .strict(),
  window: z
    .object({
      initialSize: WindowSizeSchema,
    })
    .strict(),
  appearance: z
    .object({
      themeId: z.string().trim().min(1).max(100).optional(),
    })
    .strict(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
};

function validateSceneSubscriptions(
  profile: { scenes: { primarySceneId: string; sceneIds: string[] } },
  context: z.RefinementCtx,
): void {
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
}

const LegacyAppProfileSchema = z
  .object({
    schemaVersion: z.literal(LEGACY_APP_PROFILE_SCHEMA_VERSION),
    ...AppProfileFields,
  })
  .strict()
  .superRefine(validateSceneSubscriptions);

export const AppProfileSchema = z
  .object({
    schemaVersion: z.literal(APP_PROFILE_SCHEMA_VERSION),
    ...AppProfileFields,
    automation: AppAutomationConfigurationSchema.optional(),
  })
  .strict()
  .superRefine(validateSceneSubscriptions);

export type AppProfile = z.infer<typeof AppProfileSchema>;

export const AppProfileManifestSchema = z
  .union([AppProfileSchema, LegacyAppProfileSchema])
  .transform((profile): AppProfile => {
    if (profile.schemaVersion === APP_PROFILE_SCHEMA_VERSION) {
      return profile;
    }
    return {
      ...profile,
      schemaVersion: APP_PROFILE_SCHEMA_VERSION,
    };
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
