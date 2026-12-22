# Local Quick Start

This walkthrough demonstrates MRP with one existing automation and MRP Desktop.
It is intentionally small: the automation collects its normal data, publishes the same
in-memory result as an MRP fragment, and keeps its original output primary.

> **Local MVP boundary:** the automation host, MRP MCP service, relay, and Electron client
> must be able to reach each other. A hosted automation cannot reach a relay bound to the
> Mac's `127.0.0.1`; use a local automation host or a remotely reachable authenticated
> relay.

## How Agnostic Is MRP?

| Layer              | Boundary                                                                                         |
| ------------------ | ------------------------------------------------------------------------------------------------ |
| Protocol           | Model-, agent-, application-, client-, and data-source-agnostic                                  |
| Automation runtime | Any host that can discover and call `mrp_upsert_scene_fragment` through MCP                      |
| Authoring          | The current reference flow uses the GitHub Copilot App and the `connect-automation-to-mrp` skill |
| Rendering          | Client-SDK agnostic by design; the current implemented client is Electron                        |

The skill is used once by the authoring agent. Normal automation runs do not invoke the
skill; they call the registered MRP MCP tool directly.

## 1. Configure Copilot for MRP

MRP requires Node.js 20 or later and npm 10 or later.

```bash
git clone https://github.com/noam123/model-rendering-protocol.git
cd model-rendering-protocol
npm ci
npm run setup
```

The guided `setup` command builds the monorepo, installs the
`connect-automation-to-mrp` skill, safely merges the two local stdio MCP registrations into
`$HOME/.copilot/mcp-config.json`. It preserves unrelated configuration and existing
MRP environment values such as `MRP_API_KEY` and a custom `MRP_RELAY_URL`. Set
`COPILOT_HOME` to target a non-default Copilot home or set `MRP_RELAY_URL` to configure a
new publication relay URL explicitly.

The guide then lists valid profiles from `~/.mrp/apps` (or the configured `MRP_HOME`),
lets you reuse one, or creates one through `AppProfileManager`. New-profile setup asks only
for display name, optional purpose, relay URL, initial scene ID, and initial window size.
The relay and scene prompts default to the loopback relay and `scene.<derived-app-id>`.
Credentials are never requested or written to the profile. The command finishes by printing
the exact Desktop launch command.

For CI, provisioning, or another non-interactive environment, use:

```bash
npm run setup:ghcp
```

`setup:ghcp` builds MRP, registers GitHub Copilot MCP services, installs the
`connect-automation-to-mrp` skill, and atomically installs the GitHub Copilot agent controller
extension. The legacy `setup:copilot` name remains an alias for this flavor. It does not list,
select, or create an app profile. Guided `npm run setup` fails explicitly when no interactive
terminal is available.

Provider setup is flavor-specific so future Claude, Codex, Microsoft 365 Copilot, or other
integrations can install only their own transport and controller components. Unsupported
flavors are not exposed as placeholder commands.

Restart Copilot after the command completes so the host reloads its MCP configuration and
rediscovers the skill.

The current setup command does not manage schema-version-2 host connections and bindings.
Publication works without that control plane.
Interactive Play against a real saved Copilot automation requires installing the production
extension package through `setup:ghcp`, creating the app-scoped agent controller session,
starting its authenticated adapter WebSocket, and persisting the binding. The production path
is implemented and live accepted, but normal setup does not automate those remaining
provisioning steps yet. Follow
[GitHub Copilot Play acceptance](./2026-12-21-github-copilot-play-acceptance.md) for the
current manual procedure.

Create that controller as a local chat with `coordinate_with_creator: false` so control-plane
launch turns remain isolated from the setup conversation. Periodic model-mediated execution
inspection is intentionally disabled.

The local resolver supports an `os-credential://mrp/<appId>/<hostId>` reference backed by
macOS Keychain, Windows Credential Manager, or Linux Secret Service. Current setup does not
yet create that secret. Cloud relay access uses a separate outbound credential or workload
identity; it never reuses or receives the local agent-controller pairing secret.

The Copilot controller path is host-specific. Claude, Codex, and other automation hosts need
their own adapter strategies and may use direct lifecycle APIs instead of an extension and
agent controller session.

## 2. Start the Local Relay

Create the relay's local environment file once:

```bash
cp packages/mrp-relay/.env.example packages/mrp-relay/.env
```

Then start the relay in one terminal:

```bash
npm start --workspace @mrp/relay
```

The start script loads `packages/mrp-relay/.env`. With the example values, the development
relay listens on `http://127.0.0.1:47821` without authentication. Do not expose this
unauthenticated listener beyond loopback.

Packaged startup discovers every valid profile under the configured MRP home and composes
automation hosts and bindings for all successfully configured apps. The relay is not coupled
to one selected app; an invalid automation runtime is reported and isolated to its owner.

## 3. Verify the Copilot-Managed MCP Services

The setup command registers the local app-manager and publication MCP servers directly in the
automation host. Copilot reads the absolute Node executable, absolute built CLI paths,
repository working directory, and environment from `$HOME/.copilot/mcp-config.json`.

Both servers use MCP over stdio. Copilot must spawn them so it owns their stdin/stdout pipes
and can perform MCP initialization, tool discovery, and invocation. npm workspaces organize
and build the packages; starting either MCP executable independently in a terminal does not
connect that process to Copilot. Do not start a second stdio process manually.

The generated entries have this shape:

```json
{
  "mcpServers": {
    "mrp-app-manager": {
      "type": "local",
      "command": "/absolute/path/to/node",
      "args": ["/absolute/path/to/mrp/packages/mrp-app-manager-mcp-service/dist/cli.js"],
      "cwd": "/absolute/path/to/mrp",
      "tools": ["*"]
    },
    "mrp": {
      "type": "local",
      "command": "/absolute/path/to/node",
      "args": ["/absolute/path/to/mrp/packages/mrp-mcp-service/dist/cli.js"],
      "cwd": "/absolute/path/to/mrp",
      "env": {
        "MRP_RELAY_URL": "http://127.0.0.1:47821"
      },
      "tools": ["*"]
    }
  }
}
```

Use the JSON above only as a manual fallback when the setup command cannot be used. Merge it
with existing `mcpServers` entries rather than replacing the complete file. Prefer direct
child-process registration over a host-specific custom alias or wrapper unless you have
verified the exact generated launch command. Using Node as the executable avoids depending on
generated JavaScript or npm shim execute permissions.

In a fresh representative session, confirm the authoring host discovers `mrp_list_apps`,
`mrp_get_app`, `mrp_create_app`, `mrp_update_app`, `mrp_upsert_automation_host`, and
`mrp_upsert_automation_binding`, and that the automation runtime discovers
`mrp_upsert_scene_fragment`; an enabled entry in a
settings UI proves only that configuration was accepted, not that the child process launched
or advertised its tools. A safe discovery probe may call the tool with an empty object and
expect input validation for the required `scene` and `fragment` fields. That probe does not
publish data.

If relay authentication is enabled, also provide `MRP_API_KEY` through host configuration or
its secret store, never through an automation prompt.

When publication uses a remote MCP service, keep `mrp-app-manager-mcp-service` registered
locally and replace the local `mrp` publication entry with the authenticated remote MCP URL.
The local process advertises only app tools and stores profiles under `~/.mrp/apps`; the remote
service advertises publication only.

The processes users start and keep running are the relay and the selected consumer such as
MRP Desktop. Copilot owns the lifecycle of the two local stdio MCP child processes.

## 4. Launch the Selected MRP Desktop Profile

Guided setup already selected or created the profile. If you used the non-interactive
`setup:ghcp` path, create a profile in a fresh Copilot session with `mrp_create_app`
before launching Desktop. For example, create `dev-cockpit` with relay
`http://127.0.0.1:47821`, primary scene `scene.automation-cockpit`, and a medium window.

Run the exact command printed by guided setup, or launch a known profile in another terminal:

```bash
npm start --workspace @mrp/desktop-app -- --app-id dev-cockpit
```

The `--app-id` launch option loads an existing profile. It does not create one and fails if
the selected profile is missing or invalid.

MRP Desktop resolves `~/.mrp/apps/dev-cockpit/app.json`, uses isolated Electron state under
the profile, and stores selected Dock and menu-bar resources under the profile's
`appearance/` directory.

Current manifests use schema version 2 and strict version 1 manifests are migrated in memory
when read. The multi-host model uses an `automation.hosts` array plus
`automation.bindings` entries that reference `hostId` in the same `app.json`; it does not add
host configuration or lifecycle authority to relay `snapshot.json`.

The environment-only launch remains available when no profile is selected:

```bash
MRP_RELAY_URL=http://127.0.0.1:47821 \
MRP_SCENE_ID=scene.automation-cockpit \
npm start --workspace @mrp/desktop-app
```

The generic app launches visibly under the protocol app namespace `mrp-desktop`, connects to
the named scene, and waits for an authoritative keyframe. Producers targeting a configured
profile such as `dev-cockpit` must publish that profile's app ID instead.

Use the gear control beside the scene tabs in MRP Desktop to choose local Dock and menu-bar
PNG resources. For a profile launch, the app copies selected files into that profile's managed
appearance directory and applies them immediately. Menu-bar artwork is scaled to native
menu-bar dimensions and retains the selected image's colors and transparency. The packaged
default remains an adaptive monochrome macOS template image.
Appearance is a local consumer preference; it does not modify the scene or automation.

### Choose an Adoption Level

1. **Out of the box:** run MRP Desktop with environment configuration as shown above.
2. **Configuration only:** use built-in appearance settings today and future profiles for
   connections, themes, subscriptions, and window defaults without maintaining application
   source.
3. **Custom product:** create a separate repository, depend on `@mrp/electron-sdk`, and own
   branding, packaging, signing, and custom behavior there.

## 5. Create an Automation

Create an automation in the GitHub Copilot App, or another MCP-capable host, with useful
primary behavior. For example:

```text
Every weekday, collect my active work items using the existing ADO tools. Sort them by
priority and target date, then return a concise summary and a detailed list.
```

Run or validate that primary behavior before adding MRP. MRP must not expand the source
query scope, add source calls, or replace the normal result.

## 6. Ask the Authoring Agent to Connect It

In the automation's authoring chat:

```text
Use the `connect-automation-to-mrp` skill to add this existing automation to
app `dev-cockpit`, scene `scene.automation-cockpit`, as an additional output.

Use only data the automation already collects. Show a concise active-item count in the
overview and a detail table ordered by name. Preserve the original prompt verbatim, its
schedule, enabled state, model, mode, workspace, normal output, existing destinations, and
source-call budget.

Use MRP Desktop and its supported generic MRP primitives. Do not trigger the real
automation until you have verified the update and requested my explicit approval.
```

The authoring agent should retrieve and hash the existing prompt, append a delimited MRP
section, retrieve the workflow again, and verify that only the prompt suffix changed.

### First Scene Setup

The profile-aware authoring flow first calls `mrp_list_apps` and presents existing MRP apps
plus **Create new app**.
Selecting an existing app reuses one of its configured scenes and skips app bootstrap.
Selecting **Create new app** asks the minimal consumer questions, calls `mrp_create_app`, and
then creates the initial labeled scene shell through the first producer publication. Launch
MRP Desktop using the selected profile's app ID.

For the first fragment in that new scene, the setup needs an authoritative scene shell.
Provide or confirm only choices that materially affect the result:

- target app ID, consumer capabilities, and scene ID;
- which information belongs in this scene and whether another independent scene is needed;
- preferred semantic primitive, such as text, metrics, or a table;
- semantic ordering, grouping, and supported interactions;
- layout or density only when the defaults are unsuitable.

The consumer owns pixels, typography, responsive behavior, and platform-native controls.
Later producers joining the same composite scene must reuse its accepted label, layout, and
style rather than inventing a conflicting shell.

The protocol and setup-designer contracts support this capability-aware bootstrap. The
current local MVP does not yet expose a complete interactive bootstrap wizard, so the
authoring agent may ask these questions directly or use explicit choices in the request.

## 7. Approve One Run and Verify

After the authoring agent reports that preservation checks passed, explicitly approve one
real run. Verify all three outcomes:

1. The automation's normal result still succeeds and uses its original data collection.
2. Its output contains `MRP: delivered`, or a sanitized fail-soft delivery error.
3. The Electron Cockpit displays the published fragment in its selected scene.

MRP delivery failure must not fail or replace the primary automation result.

## Current MVP Limitations

- A loopback relay works only for producers and consumers in the same reachable local
  environment.
- The Electron client is the only implemented reference client SDK.
- Producer-authoritative Play is implemented for a declared fragment action bound to a saved
  GitHub Copilot automation. Automated controller provisioning/repair, managed persistent
  sort proposals, and revision-checked apply remain unavailable.
- Table sorting is currently consumer-local presentation. The app must not claim that a sort
  changed the automation's saved prompt or that row order was persisted to a domain source.
- Remote relay deployment and the complete first-scene bootstrap experience remain
  follow-up work.

## Next Reading

- [Additive automation integration](./2026-11-12-automation-integration-guide.md)
- [GitHub Copilot Play acceptance](./2026-12-21-github-copilot-play-acceptance.md)
- [MCP and MRP architecture](../architecture/2026-11-12-mcp-and-mrp.md)
- [Automation adapter and managed configuration](../architecture/2026-12-16-automation-adapter-and-managed-configuration.md)
- [Protocol specification v0.2](../architecture/2026-11-30-mrp-spec-v0.2.md)
- [Producer-authoritative interactions](../features/cross-component/2026-11-12-producer-authoritative-interactions/)
