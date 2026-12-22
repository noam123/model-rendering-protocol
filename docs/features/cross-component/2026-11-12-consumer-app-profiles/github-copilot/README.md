# GitHub Copilot Agent Controller App-Profile Responsibility

**Status:** Request-driven extension package, atomic setup installation, bootstrap contract
validation, local credential resolution, agent controller session identity verification,
authenticated adapter pairing, bounded reconnect health, and configured startup attachment
after extension-process recycling implemented; credential provisioning, cold-start activation,
and controller rotation remain planned.
**Global feature:** [Consumer App Profiles](../README.md).

The GitHub Copilot agent controller extension is the GitHub Copilot App-specific host strategy
bridge. It is not installed or reused for Claude, Codex, or another automation host; each
host requires its own strategy and may use a direct lifecycle API instead of an extension.

The extension code is installed once per local Copilot profile, but app-profile configuration
is per MRP app and configured host connection. Each `github-copilot-app` host entry names one
current agent controller session, one extension identity, and one opaque credential
reference. Copilot starts a separate extension process in each activated agent controller
session, producing an isolated runtime for that app and host connection.

The `setup:ghcp` provider flavor installs this extension and reads its installation identity
from package metadata. It atomically replaces the directory under
`$COPILOT_HOME/extensions/mrp-github-copilot-agent-controller`, defaulting `COPILOT_HOME` to
`~/.copilot`. This removes stale bundle files and preserves the previous installation if
replacement fails. The legacy `setup:copilot` command aliases this flavor. Users restart
Copilot after setup to activate the bundle. Installation alone creates no app profile,
controller session, credential, host, or binding.

The local reference uses `os-credential://mrp/<appId>/<hostId>`.
`@mrp/credential-store` resolves it from macOS Keychain, Windows Credential Manager, or Linux
Secret Service. Attach succeeds only when the reference resolves to a non-empty local secret.
The extension additionally requires the pairing value to be 32 bytes encoded as
43-character unpadded base64url. The secret remains in process and is not included in the
receipt. Cloud relay access uses a separate adapter credential or workload identity; the
local pairing secret is never uploaded or reused as the cloud credential.

After identity and secret validation, attach establishes the app-scoped numeric-loopback
WebSocket. The adapter sends a short-lived nonce bound to app, host, and controller-session
identity; the extension returns an HMAC-SHA-256 proof and requires a matching acceptance.
Dropped connections use bounded reconnect attempts and expose in-memory health only. If
Copilot recycles the extension process while retaining the controller session, the replacement
process resolves the one existing validated profile host with the same session and extension
identity, then establishes a new authenticated connection. Zero matches leave the session
inactive; multiple matches fail closed as ambiguous configuration.

The extension never reads or writes `app.json` directly. It uses `AppProfileManager` for the
read-only configured-host lookup after process recycling. The implemented
`mrp_github_copilot_agent_controller_attach` tool verifies that the requested agent controller
session, tool invocation session, and SDK-joined session match. Future app setup will invoke
that tool in the designated agent controller session and persist the host connection only
after identity and WebSocket health validation.

Agent controller repair creates a replacement session, validates it, and atomically rotates
the profile's session ID. Failure leaves the previous profile unchanged. Extension
installation does not grant any app lifecycle authority by itself; the app-specific profile
binding and authenticated pairing are both required.

Automated validation covers setup installation and stale-directory replacement, configured
startup attachment, inactive unmatched sessions, ambiguous configuration rejection, the attach
receipt, requested-session mismatch,
invocation/joined-session mismatch, numeric-loopback endpoint restrictions, app/host-bound
credential references, successful and failed credential resolution, authenticated pairing,
wrong-secret rejection, bounded reconnect exhaustion, undeclared fields, generated manifest,
and bundled SDK external. Remaining validation must prove live process-recycling startup attachment,
cold-start activation, real platform-store access, per-host process and WebSocket isolation
over long-running sessions, failed repair rollback, and successful controller rotation.

See the lifecycle-specific
[agent controller extension record](../../2026-11-12-producer-authoritative-interactions/github-copilot/).
