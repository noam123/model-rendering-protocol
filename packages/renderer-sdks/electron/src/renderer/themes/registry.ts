import { ELECTRON_SLATE_THEME_ID } from "../../shared/themes.js";
import type { RendererThemeDefinition } from "../../types/theme-types.js";

/** Registry that owns consumer-native theme definitions and fallback resolution. */
export class RendererThemeRegistry {
  private readonly themes = new Map<string, RendererThemeDefinition>();

  constructor(private readonly defaultTheme: RendererThemeDefinition) {
    this.register(defaultTheme);
  }

  /** Registers or replaces one validated theme. */
  public register(theme: RendererThemeDefinition): void {
    if (!theme.id.trim() || !theme.className.trim()) {
      throw new Error("renderer theme id and className are required");
    }
    this.themes.set(theme.id, theme);
  }

  /** Resolves a theme identifier with deterministic fallback. */
  public resolve(id: string | undefined): RendererThemeDefinition {
    return this.themes.get(id ?? this.defaultTheme.id) ?? this.defaultTheme;
  }

  /** Lists all registered themes. */
  public list(): RendererThemeDefinition[] {
    return [...this.themes.values()];
  }
}

const electronSlateTheme: RendererThemeDefinition = {
  id: ELECTRON_SLATE_THEME_ID,
  label: "Electron Slate",
  className: "mrp-renderer-theme--electron-slate",
};

export const rendererThemeRegistry = new RendererThemeRegistry(electronSlateTheme);
