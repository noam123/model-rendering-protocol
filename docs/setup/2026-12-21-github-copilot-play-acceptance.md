---
title: "GitHub Copilot Play Acceptance"
description: "Install, pair, and validate the production GitHub Copilot automation-controller bridge."
---

# GitHub Copilot Play Acceptance

This procedure validates the production `mrp.automation.run` path:

```text
MRP consumer -> relay -> automation adapter -> authenticated Copilot extension
-> exact agent controller session -> native run_workflow -> producer publication -> MRP consumer
```

It is a temporary manual provisioning procedure until setup owns extension installation,
pairing-secret creation, agent-controller creation, and repair. It never gives MRP permission
to query the producer's domain sources.

## Prerequisites

- Run the GitHub Copilot setup flavor:

  ```bash
  npm run setup:ghcp
  ```

  This builds the repository, registers its MCP services, and atomically installs the
  `@mrp/github-copilot-agent-controller` package in the user extension namespace.

- Select an app-profile version 2 manifest.
- Identify the saved automation ID and the exact `producerId` in the retained fragment.
- Create one local Copilot chat for the app/host connection with
  `coordinate_with_creator: false`. The controller performs only user-triggered launch turns;
  periodic model-mediated execution inspection is intentionally disabled.
- Store a 32-byte random pairing secret as 43-character unpadded base64url in the platform
  credential store at `os-credential://mrp/<appId>/<hostId>`. Never print or serialize it.

The setup command installs the built extension files into:

```text
~/.copilot/extensions/mrp-github-copilot-agent-controller/
  extension.json
  extension.mjs
  extension.mjs.map
```

Restart Copilot after setup so the host activates the installed extension.

Use the app-manager tools to upsert:

1. a `github-copilot-app` host containing the stable host ID, the extension ID, the SDK
   controller-session ID, and the opaque credential reference; and
2. a binding from the fragment's exact `(appId, producerId)` to that host and automation ID,
   allowing only `mrp.automation.run`.

The Copilot project-session handle is not necessarily the SDK session identity. Use the
extension bootstrap `SESSION_ID` or another SDK-authoritative value.

## Start and Attach

Start the packaged relay:

```bash
npm start --workspace @mrp/relay
```

Packaged startup discovers every valid local profile and prints one sanitized startup line
for each successfully configured host. A malformed profile or one app's failed host runtime
is reported without disabling unrelated apps or core relay service. The host line provides
the stable app-and-host-scoped numeric-loopback controller endpoint and the non-secret
credential reference.
Invoke
`mrp_github_copilot_agent_controller_attach` in the exact configured controller session with
those values. Success returns app, host, extension, protocol, and controller identity only.
When rotating a controller, persist and authenticate the replacement first, then archive the
previous controller so its extension process and any obsolete monitor loop stop.
After the first successful attachment, restarting the relay on the same configured host and
port does not require invoking the attach tool again; the extension reconnects automatically.
If Copilot recycles the activated extension process while retaining the controller session,
the replacement resolves the one existing validated profile host mapped to that session and
performs startup attachment automatically. This recovery does not launch an automation. A completely cold
Copilot start may still require trusted setup to reactivate the request-driven extension.
Only the scoped
`/v1/apps/<appId>/automation-hosts/<hostId>/agent-controller` endpoint is valid; the
pre-release `/agent-controller` endpoint must be rejected.

The extension must be rebuilt with the package build script. Its ESM output injects
`createRequire(import.meta.url)` so bundled CommonJS dependencies can activate in Copilot's
Node extension runtime.

## Publish and Run

The authoritative fragment must declare:

```json
{
  "type": "invoke",
  "action": "mrp.automation.run"
}
```

Launch MRP Desktop for the selected app and scene, then click Play. A protocol-level probe
may send the same app-scoped `interaction_event`, but it does not replace visual Desktop
acceptance. The only valid current payloads are `{}` and `{ "reason": "manual" }`.
Verify that Play shows `Sending run request`, changes to `Run accepted` after the controller
receipt, and that the navigation reports `Controller connected`. The interaction may remain
pending for up to 125 seconds; accepted means launch acceptance, not automation completion.

Verify the publication-driven lifecycle:

1. The accepted launch shows `Running`. The controller performs no periodic execution-session
   inspection and therefore creates no recurring controller turns or update sounds.
2. A newer matching fragment restores Play and shows `Update received`, `Update degraded`, or
   `Producer reported error` according to the producer-published status.
3. If no matching publication arrives within 30 minutes, Play is restored and the widget shows
   `Update not received`. This timeout cannot identify an exact producer or transport cause
   because the relay received no publication.

MRP must not call ADO, Teams, or another domain source to manufacture an update.

Do not trigger the real automation during acceptance without explicit user approval.

## Accepted Production Evidence

The 2026-12-21 acceptance used app `dev-cockpit`, scene `scene.work-items`, fragment
`work-items`, producer `workflow.my-work-items-summary`, and host `copilot-primary`.

- interaction event: `5be9bdc8-6843-4f5d-ae2f-86f960706988`;
- accepted run: `0e6ffc19-f1c9-4b50-bcd6-5856155c1d08`;
- execution session: `ca3c6d42-5f95-4f39-8321-543917841d90`;
- initial fragment: version 18, `dataAsOf` `2026-12-21T07:16:15.023Z`;
- authoritative publication: version 19, `dataAsOf` `2026-12-21T08:17:52.913Z`.

The first probe deliberately demonstrated strict payload rejection by sending an unsupported
reason. No automation launched for that rejected event. The corrected manual payload launched
exactly one run.

The version-19 producer publication initially omitted the fragment interaction and therefore
removed Play. The saved automation was updated by appending `[MRP_INTERACTIONS_V1]`; its
original 6,395-character prompt prefix retained SHA-256
`25b7016891300a77bc55b17511d5c8930b26b45a4f119101c602529e2ad537f7`, and its schedule,
model, reasoning effort, host, enabled state, mode, and workspace type remained unchanged.
The current fragment was republished from the already-collected version-19 data with Play
restored at version 21. No second automation run or additional ADO call was made. The next
normal scheduled or explicitly approved run remains the verification that the corrected
producer prompt preserves the declaration itself.

## Troubleshooting

- **Attach identity mismatch:** replace the profile's controller identity with the SDK
  session ID, not the project-session handle, then restart the relay and request attachment
  again.
- **Controller does not recover after relay restart:** verify the installed extension includes
  stable-path parsing and persistent reconnect support, then perform one final attachment to
  the stable endpoint. Future restarts on the same relay origin recover automatically.
- **Dynamic `require` activation failure:** rebuild and reinstall the current bundle; do not
  copy an older `extension.mjs`.
- **No binding found:** compare the profile binding with the fragment's authoritative
  `producerId`; names that look equivalent are not aliases.
- **Invalid action payload:** send `{}` or `{ "reason": "manual" }`.
- **Accepted but no update:** inspect the automation execution and its normal fail-soft MRP
  delivery result. Keep execution and publication diagnoses separate; neither launch
  acceptance nor execution-session idleness proves a new fragment publication.

See the
[producer-authoritative interaction contract](../features/cross-component/2026-11-12-producer-authoritative-interactions/)
and
[automation adapter architecture](../architecture/2026-12-16-automation-adapter-and-managed-configuration.md).
