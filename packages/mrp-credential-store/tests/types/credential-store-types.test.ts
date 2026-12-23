import { CredentialStoreError, parseOsCredentialRef, resolveOsCredential } from "@mrp/credential-store";
import type { CredentialStoreErrorCode } from "@mrp/credential-store";

const credentialRef = "os-credential://mrp/dev-cockpit/copilot-primary";
const parsed = parseOsCredentialRef(credentialRef);
const ref: string = parsed.ref;
const service: "mrp" = parsed.service;
const appId: string = parsed.appId;
const credentialId: string = parsed.credentialId;

const credential: Promise<string> = resolveOsCredential(credentialRef);
const injectedCredential: Promise<string> = resolveOsCredential(credentialRef, {
  platform: "linux",
  runCommand: async (command, args, options) => {
    const executable: string = command;
    const argumentsList: string[] = args;
    const encoding: "utf8" = options.encoding;
    const maxBuffer: number = options.maxBuffer;
    const timeout: number = options.timeout;
    const windowsHide: boolean = options.windowsHide;
    return { stdout: "mock-pairing-secret" };
  },
});

const error: Error = new CredentialStoreError("credential_not_found", "Missing credential.");
const code: CredentialStoreErrorCode = new CredentialStoreError("invalid_credential_ref", "Invalid reference.").code;

// @ts-expect-error Parsed identifiers must not degrade to any.
const invalidAppId: number = parsed.appId;
// @ts-expect-error Resolved credentials are strings, not numbers.
const invalidCredential: Promise<number> = resolveOsCredential(credentialRef);
// @ts-expect-error Only the resolver's documented error codes are accepted.
new CredentialStoreError("unknown_error", "Unknown error.");
// @ts-expect-error Command runners must return text output.
resolveOsCredential(credentialRef, { runCommand: async () => ({ stdout: 123 }) });
