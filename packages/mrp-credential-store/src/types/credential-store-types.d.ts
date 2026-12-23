export { CredentialStoreError } from "../errors/credential-store-error.mjs";

export type CredentialStoreErrorCode =
  | "invalid_credential_ref"
  | "credential_not_found"
  | "credential_store_unavailable"
  | "credential_value_invalid"
  | "unsupported_platform";

export interface OsCredentialRef {
  ref: string;
  service: "mrp";
  appId: string;
  credentialId: string;
}

export interface CredentialCommandOptions {
  encoding: "utf8";
  maxBuffer: number;
  timeout: number;
  windowsHide: boolean;
}

export interface ResolveOsCredentialOptions {
  platform?: NodeJS.Platform;
  runCommand?: (command: string, args: string[], options: CredentialCommandOptions) => Promise<{ stdout: string }>;
}

export function parseOsCredentialRef(value: unknown): OsCredentialRef;

export function resolveOsCredential(credentialRef: string, options?: ResolveOsCredentialOptions): Promise<string>;
