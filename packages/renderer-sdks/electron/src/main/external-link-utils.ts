/** Returns a normalized browser-safe URL for links that may leave the Electron renderer. */
export function resolveExternalHttpUrl(candidate: string): string | undefined {
  try {
    const url = new URL(candidate);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}
