import type { CapabilitiesMessage } from "@mrp/core";
import { ELECTRON_THEME_IDS } from "./themes.js";

export const ELECTRON_CAPABILITIES: CapabilitiesMessage = {
  messageType: "capabilities",
  mrpVersion: "0.2",
  consumerId: "mrp-electron",
  supportedPrimitives: ["metric", "metric-group", "kpi-summary", "text", "table", "chart"],
  supportedContentTypes: ["text/plain", "text/markdown"],
  supportedInteractions: ["navigate", "invoke"],
  supportedCharts: [{ chartType: "line", xAxisType: "temporal", yAxisType: "quantitative" }],
  supportedTableRowDetails: ["chart", "text"],
  supportedLayouts: ["stack", "grid", "columns"],
  supportedStyle: {
    colorSchemes: ["system", "light", "dark", "high-contrast"],
    themes: [...ELECTRON_THEME_IDS],
    densities: ["compact", "comfortable", "spacious"],
    surfaces: ["flat", "cards", "grouped"],
    accents: ["neutral", "blue", "green", "purple", "orange", "red"],
    radii: ["none", "small", "medium", "large"],
  },
  constraints: {
    maxElements: 50,
    viewport: {
      width: 720,
      height: 640,
      minWidth: 360,
      minHeight: 320,
      resizable: true,
    },
    maxLayoutColumns: 2,
    interactivity: true,
  },
  interactionMode: "authoritative-roundtrip",
  frameMode: "delta",
};
