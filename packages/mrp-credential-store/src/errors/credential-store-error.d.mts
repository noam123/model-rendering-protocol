import type { CredentialStoreErrorCode } from "../types/credential-store-types.js";

export class CredentialStoreError extends Error {
  constructor(code: CredentialStoreErrorCode, message: string);

  readonly code: CredentialStoreErrorCode;
}
