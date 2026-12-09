import type { CapabilitiesMessage, PrimitiveType, SceneLayout, SceneStyle } from "@mrp/core";

/** Renderable component considered during guided setup. */
export interface SetupComponent {
  id: string;
  label: string;
  primitive: PrimitiveType;
  importance?: "primary" | "secondary" | "summary";
}

/** Inputs required to produce consumer-compatible setup proposals. */
export interface SetupDesignRequest {
  components: SetupComponent[];
  capabilities: CapabilitiesMessage;
  preferredColorScheme?: SceneStyle["colorScheme"];
  preferredTheme?: string;
  preferredAccent?: SceneStyle["accent"];
  preferredDensity?: SceneStyle["density"];
}

/** Validated layout and style recommendation. */
export interface SetupDesignProposal {
  id: string;
  label: string;
  rationale: string;
  layout: SceneLayout;
  style: SceneStyle;
}

/** UI/UX design boundary used by the setup orchestrator. */
export interface UiUxDesignerAgent {
  propose(request: SetupDesignRequest): Promise<SetupDesignProposal[]>;
}
