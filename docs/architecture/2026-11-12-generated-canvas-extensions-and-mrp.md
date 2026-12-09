# Generated Canvas Extensions and MRP

A GitHub Copilot App canvas extension lets an agent produce interactive UI by writing
code. An automation can be instructed to author an `extension.mjs` with a chosen layout,
and the app will fork it, register its canvas, and render it in a side panel. That is
agent-driven UI, which overlaps MRP's stated purpose and therefore needs an explicit
boundary rather than an implicit assumption that MRP is the only option.

This document records where the two approaches genuinely compete, where they do not, and
what that means for MRP's differentiation.

## The Core Distinction

The difference is not "who draws pixels." It is **what the agent produces**.

|                       | Generated canvas extension                | MRP                                                        |
| --------------------- | ----------------------------------------- | ---------------------------------------------------------- |
| Agent output          | Source code, written once                 | Data, published every run                                  |
| Layout authority      | Frozen in generated code                  | Consumer-owned, negotiated from semantic intent            |
| Changing presentation | Rewrite the code and reload the extension | Consumer setting or renderer change; producers untouched   |
| Review surface        | Whatever code the agent emitted           | A fixed, reviewed renderer plus a validated payload schema |

A canvas extension is a code-generation strategy. MRP is a publication protocol. Both end
with UI on screen, but the artifact the automation is trusted to emit is different, and
that difference drives everything below.

## Where Canvas Extensions Are the Better Choice

MRP should not be recommended for these cases:

- one automation that needs one bespoke panel, now;
- rich or unusual interactions that generic primitives do not express;
- UI whose value is its custom design rather than its composability;
- workflows where no retained state is needed and no infrastructure should be run.

A canvas extension requires no relay, no producer SDK, and no client SDK. When the
requirement is a single self-contained panel, MRP is unnecessary overhead.

## Where MRP Remains Differentiated

### Constrained producer blast radius

A generated `extension.mjs` is unsandboxed Node. It can reach `child_process`, `fs`, and
the network with the user's full privileges. Instructing an automation to author one is
instructing it to author arbitrary code execution, reviewed only as thoroughly as the user
reviews generated code.

An MRP producer can only emit schema-validated semantic primitives to a known relay
endpoint. A malformed or hostile payload is rejected by validation rather than executed.
This is the difference that makes unattended, scheduled publication acceptable.

### Composition across independent owners

A canvas is owned by the single extension that declares it. Several automations wanting
one shared surface must either take separate panels or edit the same file, where each
authoring agent can overwrite another's work with no ownership boundary.

MRP composes independently owned fragments into one scene at the relay, keyed by
`(appId, sceneId)`. Producers do not coordinate, do not share a file, and cannot
overwrite each other. This is MRP's strongest structural advantage and the case a
demonstration should lead with.

### Retention and recovery as protocol behavior

A canvas has no retained state unless the extension implements storage itself. MRP treats
retention as protocol-level: the relay holds canonical scene state, and keyframe replay,
sequence-gap recovery, reconnect, freshness, and stale-data retention behave the same for
every client.

### Host and client agnosticism

Canvas extensions are specific to the Copilot App. They are forked child processes
speaking JSON-RPC over stdio, not network services, and cannot be reached by another MCP
host or a hosted automation. MRP's producer path is ordinary MCP and its consumer path is
an ordinary transport, so neither end is bound to one vendor's application.

## Observed Extension Lifecycle Behavior

Measured locally against a scratch canvas extension, because the constraint materially
affects whether a canvas can act as an MRP consumer:

- the extension process is **not** tied to canvas panel visibility, and **not** tied to
  which session is in the foreground. Across a 16-minute observation spanning both a panel
  close and a switch to another session and back, a 2-second heartbeat recorded 493
  entries with a maximum gap of 2.004 seconds under a single unchanged process id and a
  single process start;
- closing the panel did **not** invoke the canvas `onClose` handler, and returning to the
  session did not re-invoke `open`, indicating the host hides the panel rather than
  destroying the canvas instance;
- the host re-opens a live canvas automatically after an explicit extension reload;
- extensions are documented to reload on `/clear` and when the foreground session is
  replaced. Sidebar session switching did not produce a reload in this build. The `/clear`
  path and application restart remain untested.

The practical conclusion is that a canvas extension can hold a long-lived relay
subscription across panel closes and session switches, which makes it viable as a
background MRP consumer. A canvas consumer should still recover through keyframe replay
rather than assume a permanently durable socket, because reload paths exist that were not
exercised here and because retention correctly belongs to the relay rather than to any
client.

## Consequences for MRP

1. MRP's differentiation is **not** "an agent can produce UI." Canvas extensions already
   do that. Claiming that as the value proposition is inaccurate and invites the
   comparison to be lost.
2. The defensible differentiation is composition across independently owned producers,
   protocol-level retention and recovery, a constrained producer blast radius, and host
   and client agnosticism.
3. Roadmap work whose demonstrable outcome is "one automation renders one table" is weaker
   than the canvas alternative and should be justified against it, or reframed to
   exercise multi-producer composition.
4. A canvas-hosted MRP consumer is worth building precisely because it renders the shared
   composed scene rather than a bespoke panel, which demonstrates the distinction rather
   than asserting it. This is tracked as roadmap milestone M9.

## Related Documents

- [MCP and MRP architecture boundary](./2026-11-12-mcp-and-mrp.md)
- [MRP protocol specification v0.2](./2026-11-30-mrp-spec-v0.2.md)
- [Road map](../planning/2026-11-12-road-map.md)
