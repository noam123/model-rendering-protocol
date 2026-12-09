export function selectSupportedValue<T>(preferred: T | undefined, supported: readonly T[] | undefined, fallback: T): T {
  if (preferred !== undefined && (!supported || supported.includes(preferred))) {
    return preferred;
  }
  return supported?.[0] ?? fallback;
}
