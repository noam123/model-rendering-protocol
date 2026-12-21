import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  AppIdSchema,
  AppManagerError,
  AppProfileManager,
  CreateAppProfileInputSchema,
  UpsertAutomationBindingInputSchema,
  UpsertAutomationHostInputSchema,
  UpdateAppProfileInputSchema,
  type CreateAppProfileInput,
  type UpsertAutomationBindingInput,
  type UpsertAutomationHostInput,
  type UpdateAppProfileInput,
} from "@mrp/app-manager";

export function registerAppManagerTools(server: McpServer, appManager: AppProfileManager): void {
  server.registerTool(
    "mrp_list_apps",
    {
      description:
        "List local MRP consumer app profiles from the current user's managed profile store. " +
        "This tool is available only through the local stdio MRP app manager service.",
      inputSchema: {},
    },
    async () => {
      try {
        const apps = await appManager.listAppProfiles();
        return appToolSuccess({ apps });
      } catch (error) {
        return appToolFailure(error);
      }
    },
  );

  server.registerTool(
    "mrp_get_app",
    {
      description:
        "Read one local MRP consumer app profile by its validated app ID. " +
        "This tool does not read arbitrary filesystem paths.",
      inputSchema: { appId: AppIdSchema },
    },
    async (input) => {
      try {
        const app = await appManager.getAppProfile(input.appId);
        return appToolSuccess({ app });
      } catch (error) {
        return appToolFailure(error);
      }
    },
  );

  server.registerTool(
    "mrp_create_app",
    {
      description:
        "Create a local no-code MRP consumer app profile under the managed profile store. " +
        "Never include plaintext credentials; use credentialRef when needed.",
      inputSchema: CreateAppProfileInputSchema.shape,
    },
    async (input) => {
      try {
        const app = await appManager.createAppProfile(input as CreateAppProfileInput);
        return appToolSuccess({ app });
      } catch (error) {
        return appToolFailure(error);
      }
    },
  );

  server.registerTool(
    "mrp_update_app",
    {
      description:
        "Update mutable settings for one local MRP consumer app profile. " +
        "The app ID and schema version remain stable.",
      inputSchema: UpdateAppProfileInputSchema.shape,
    },
    async (input) => {
      try {
        const app = await appManager.updateAppProfile(input as UpdateAppProfileInput);
        return appToolSuccess({ app });
      } catch (error) {
        return appToolFailure(error);
      }
    },
  );

  server.registerTool(
    "mrp_upsert_automation_host",
    {
      description:
        "Create or replace one trusted automation-host connection in a local MRP app profile. " +
        "Use only host-specific validated configuration and opaque credential references; " +
        "this tool does not launch, connect, or repair the host.",
      inputSchema: UpsertAutomationHostInputSchema.shape,
    },
    async (input) => {
      try {
        const app = await appManager.upsertAutomationHost(input as UpsertAutomationHostInput);
        return appToolSuccess({ app });
      } catch (error) {
        return appToolFailure(error);
      }
    },
  );

  server.registerTool(
    "mrp_upsert_automation_binding",
    {
      description:
        "Create or replace one producer-to-automation binding in a local MRP app profile. " +
        "The referenced hostId must already be configured and allowedActions are an explicit allow-list.",
      inputSchema: UpsertAutomationBindingInputSchema.shape,
    },
    async (input) => {
      try {
        const app = await appManager.upsertAutomationBinding(input as UpsertAutomationBindingInput);
        return appToolSuccess({ app });
      } catch (error) {
        return appToolFailure(error);
      }
    },
  );
}

function appToolSuccess(payload: Record<string, unknown>) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(payload) }],
    structuredContent: payload,
  };
}

function appToolFailure(error: unknown) {
  const appError =
    error instanceof AppManagerError
      ? error
      : new AppManagerError("Local app profile operation failed", "storage_error");
  return {
    isError: true,
    content: [
      {
        type: "text" as const,
        text: JSON.stringify({
          code: appError.code,
          message: appError.message,
        }),
      },
    ],
  };
}
