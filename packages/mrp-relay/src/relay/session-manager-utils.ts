/** Returns the current UTC timestamp in protocol format. */
export function currentIsoTimestamp(): string {
  return new Date().toISOString();
}
