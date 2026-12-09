import type { SceneLayout, SceneStyle } from "@mrp/core";
import type { SetupDesignProposal, SetupDesignRequest, UiUxDesignerAgent } from "../types/setup-types.js";
import { selectSupportedValue } from "./setup-utils.js";

export const UI_UX_DESIGNER_SYSTEM_INSTRUCTIONS = [
  "Act as MRP's use-case-neutral UI/UX designer.",
  "Use only capabilities declared by the target consumer.",
  "Return generic layout and style intent; never return CSS or executable code.",
  "Keep setup simple and ask only choices that materially affect the result.",
  "Treat domain names as scene data, never as protocol features.",
].join(" ");

/** Produces deterministic setup proposals from consumer capabilities. */
export class PresetUiUxDesignerAgent implements UiUxDesignerAgent {
  public async propose(request: SetupDesignRequest): Promise<SetupDesignProposal[]> {
    const { capabilities } = request;
    const supportedStyle = capabilities.supportedStyle;
    const defaultTheme = supportedStyle?.themes?.[0];
    const layoutType = capabilities.supportedLayouts?.includes("grid") ? "grid" : "stack";
    const maxColumns = Math.max(1, capabilities.constraints?.maxLayoutColumns ?? 1);
    const columns = layoutType === "grid" ? Math.min(2, maxColumns) : undefined;

    const layout: SceneLayout = {
      type: layoutType,
      gap: request.preferredDensity === "compact" ? "small" : "medium",
      overflow: "scroll",
      ...(columns ? { columns } : {}),
    };

    const style: SceneStyle = {
      colorScheme: selectSupportedValue(request.preferredColorScheme, supportedStyle?.colorSchemes, "system"),
      ...(defaultTheme
        ? {
            theme: selectSupportedValue(request.preferredTheme, supportedStyle?.themes, defaultTheme),
          }
        : {}),
      density: selectSupportedValue(request.preferredDensity, supportedStyle?.densities, "comfortable"),
      surface: selectSupportedValue("cards", supportedStyle?.surfaces, "cards"),
      accent: selectSupportedValue(request.preferredAccent, supportedStyle?.accents, "neutral"),
      radius: selectSupportedValue("medium", supportedStyle?.radii, "medium"),
    };

    return [
      {
        id: "responsive-scene",
        label: "Responsive scene",
        rationale: "Keeps all components visible while the consumer owns responsive placement.",
        layout,
        style,
      },
    ];
  }
}
