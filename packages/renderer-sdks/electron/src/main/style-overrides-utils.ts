import type { SceneStyle } from "@mrp/core";

/** Applies a consumer-managed theme without changing producer style fields. */
export function applyThemeOverride(style: SceneStyle | undefined, themeId: string | undefined): SceneStyle | undefined {
  if (!themeId) {
    return style;
  }
  return {
    ...style,
    theme: themeId,
  };
}
