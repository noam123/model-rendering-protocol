# `@mrp/credential-store`

Portable read-only resolution for MRP `os-credential://` references.

```text
os-credential://mrp/<appId>/<credentialId>
```

The package maps one reference to:

- macOS Keychain generic passwords, using service `mrp/<appId>` and account
  `<credentialId>`;
- Windows Credential Manager generic credentials, using target
  `mrp/<appId>/<credentialId>` and UTF-8 credential-blob bytes; or
- Linux Secret Service attributes `service=mrp`, `app-id=<appId>`, and
  `credential-id=<credentialId>`.

The resolver returns secret material only to its trusted in-process caller. It never logs,
persists, or places the secret in command arguments. Errors expose deterministic codes without
raw credential-store output. Credential creation, rotation, deletion, cloud secret managers,
workload identity, and mTLS are outside this package.
