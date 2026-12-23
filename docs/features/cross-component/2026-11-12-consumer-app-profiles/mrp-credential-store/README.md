# MRP Credential Store Responsibility

**Status:** Portable read-only resolver implemented for macOS, Windows, and Linux.
Credential creation, rotation, deletion, and cloud authentication remain deferred.
**Global feature:** [Consumer App Profiles](../README.md).

`@mrp/credential-store` owns the local interpretation and read-only resolution of
`os-credential://mrp/<appId>/<credentialId>` references. Profile management stores only the
reference; trusted runtime components call this package when they need the secret.

## Public Contract and Dependencies

`parseOsCredentialRef()` returns the bound app and credential identifiers after rejecting
userinfo, query parameters, fragments, unsupported authorities, and malformed IDs.
`resolveOsCredential()` resolves the reference through the current platform and returns the
secret only to its in-process caller
([index.mjs](../../../../../packages/mrp-credential-store/src/index.mjs)).

The package exports checked-in TypeScript declarations for parsed references, resolver
options, credential results, and deterministic error codes
([credential-store-types.d.ts](../../../../../packages/mrp-credential-store/src/types/credential-store-types.d.ts)).
Consumers do not need a declaration-generation build step or an untyped module shim.
The source declaration is explicitly exempted from the repository's generated declaration
ignore rule.

The package uses only Node.js process APIs and installed operating-system facilities:

| Platform | Lookup contract                                                                                 |
| -------- | ----------------------------------------------------------------------------------------------- |
| macOS    | Keychain generic password, service `mrp/<appId>`, account `<credentialId>`                      |
| Windows  | Credential Manager generic credential target `mrp/<appId>/<credentialId>` with UTF-8 blob bytes |
| Linux    | Secret Service attributes `service=mrp`, `app-id`, and `credential-id`                          |

## Invariants and Failure Behavior

- Secret material never appears in the credential URI or child-process arguments.
- Raw operating-system errors and command output are not propagated.
- Missing credentials, unavailable stores, unsupported platforms, invalid references, and
  invalid values have deterministic error codes.
- The package never logs or persists resolved values.
- Cloud secret managers, workload identity, and mTLS are separate deployment strategies and
  are not mapped through the local `os-credential://` resolver.

## Runtime Requirements

macOS requires the built-in `security` command. Windows requires Windows PowerShell and the
Credential Manager API. Linux requires a Secret Service-compatible daemon and `secret-tool`.
Credential provisioning must use the exact lookup keys above.

## Validation

Automated tests cover strict parsing, all three platform mappings, absence of secret material
from command arguments, trailing-line handling, missing and unavailable stores, unsupported
platforms, invalid values, and sanitized failures
([credential-store.test.mjs](../../../../../packages/mrp-credential-store/tests/credential-store.test.mjs)).

The package typecheck also compiles a consumer through the public package export with
declaration checking enabled. It covers inferred command-runner arguments, string results,
and rejection of invalid error codes and output types
([credential-store-types.test.ts](../../../../../packages/mrp-credential-store/tests/types/credential-store-types.test.ts)).

## Deferred Work

- Add trusted setup operations for cryptographically random secret creation and rotation.
- Add deletion and explicit health diagnostics.
- Implement nonce/HMAC WebSocket authentication using the resolved pairing secret.
- Add deployment-specific workload identity, mTLS, and cloud secret-manager strategies
  outside this local resolver.
