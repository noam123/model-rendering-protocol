---
title: "@mrp/github-copilot-agent-controller"
description: "GitHub Copilot agent controller extension for MRP automation lifecycle commands."
---

# @mrp/github-copilot-agent-controller

## Purpose

This package owns the GitHub Copilot App side of the MRP automation-host strategy. Copilot
launches the built `extension.mjs` as a Node.js child process and connects it to one visible
agent controller session through SDK JSON-RPC over stdio.

The extension is not a universal automation-host integration. Claude, Codex, and other hosts
require separate `AutomationHostStrategy` implementations using their supported lifecycle
surfaces.

## Current Scope

The request-driven `mrp_github_copilot_agent_controller_attach` tool verifies setup identity:

```text
trusted agentControllerSessionId
  == tool invocation session ID
  == SDK joinSession() session ID
```

The attach request also carries a stable app-and-host-scoped numeric-loopback adapter endpoint and
`os-credential://mrp/<appId>/<hostId>` reference. The parser binds both values to the
requested app and host, rejects embedded credentials and arbitrary local/remote destinations,
and rejects the pre-release unscoped `/agent-controller` path.
and omits them from the sanitized receipt. `@mrp/credential-store` resolves the reference
through the current operating-system store before attach succeeds. The secret remains
in-process, must be a 32-byte value encoded as 43-character unpadded base64url, and is not
returned. The extension then opens the numeric-loopback WebSocket, validates the
connection-bound challenge, and proves secret possession with HMAC-SHA-256 before returning
the sanitized attachment receipt.

The client retries failed or dropped connections with capped exponential delay for the
controller process lifetime and exposes in-memory connection health. Because the endpoint is
hosted on the relay's fixed listener, relay restarts recover without another attach turn.
When Copilot recycles the extension process but retains the controller session, the replacement
process uses `@mrp/app-manager` to resolve the one existing validated host configuration owned
by its SDK-joined session and performs startup attachment. Ordinary sessions with no matching host remain
inactive, and ambiguous profile matches are rejected without resolving credentials.
After authentication it validates app/host/session-bound,
expiring run commands and processes them serially. A restricted `session.sendAndWait()` turn
may authorize exactly one native `run_workflow` invocation for the validated automation ID.
The controller response must contain only bounded run and execution-session identifiers,
which are returned in a correlated sanitized receipt.

## Build and Installation Shape

```bash
npm run build --workspace @mrp/github-copilot-agent-controller
```

The build produces an installable `dist/` directory:

```text
dist/
  extension.mjs
  extension.mjs.map
  extension.json
```

MRP-owned modules, including the read-only app-profile manager, are bundled.
`@microsoft/copilot-sdk/extension` remains external because
Copilot supplies it to launched extension processes. The ESM bundle injects Node
`createRequire(import.meta.url)` because bundled CommonJS dependencies such as `ws` require
Node's runtime `require`; package tests guard this production activation requirement.
Run the GitHub Copilot setup flavor:

```bash
npm run setup:ghcp
```

The flavor reads the package's declared Copilot extension ID and atomically replaces its
installed directory with the contents of `dist/`. The legacy `setup:copilot` command is an
alias for `setup:ghcp`.

```text
~/.copilot/extensions/mrp-github-copilot-agent-controller/
```

Restart Copilot after setup so the host activates the installed bundle.

## Development

```bash
npm run test --workspace @mrp/github-copilot-agent-controller
npm run typecheck --workspace @mrp/github-copilot-agent-controller
```

Tests cover successful identity verification, configured startup attachment after extension-process
recycling, inactive ordinary sessions, ambiguous profile rejection, requested and invocation
session mismatches, defensive malformed-input rejection, authenticated command transport,
exact workflow-tool authorization, invalid controller responses, sanitized host failures,
generated discovery metadata, stable-path validation, relay restart reconnection, and the
bundled SDK external.

The 2026-12-21 live acceptance verified real request-driven discovery, platform credential
resolution, authenticated attachment, one restricted native workflow launch, and later
producer-authoritative MRP publication. See the
[acceptance procedure](../../../docs/setup/2026-12-21-github-copilot-play-acceptance.md).

## Safety Boundaries

- Initial extension activation remains request-driven. A replacement process may perform startup attachment only for
  the one host already mapped to its exact SDK-joined session.
- It reads profiles only through `AppProfileManager` validation and never writes them.
- It does not query ADO, Teams, or another producer data source.
- It does not publish MRP fragments.
- It launches only the saved automation ID carried by a validated, connection-scoped command.
- During that control turn it denies every tool except one exact `run_workflow` invocation.
- It never accepts or returns plaintext credentials.
- It accepts only the portable OS credential reference and resolves it through macOS
  Keychain, Windows Credential Manager, or Linux Secret Service.
- Cloud relay authentication is a separate outbound trust boundary and never receives the
  local pairing secret.

See
[Automation Adapter and Managed Configuration](../../../docs/architecture/2026-12-16-automation-adapter-and-managed-configuration.md)
and the
[agent controller extension feature record](../../../docs/features/cross-component/2026-11-12-producer-authoritative-interactions/github-copilot/).
