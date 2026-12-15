---
title: "Boardstate and A2UI Gap Map"
description: "Concrete client flows, overlap, MRP advantages, implemented corrections, and prioritized gaps."
---

# Boardstate and A2UI Gap Map

## Goal

Position MRP against its closest dashboard competitor and the leading declarative generative
UI protocol without claiming established capabilities as novel. The durable MRP boundary is:

> Independent automations publish only their producer-owned retained fragments into a shared
> scene; they do not receive authority to rewrite the complete dashboard or execute UI code.

Boardstate is stronger today as a complete agent-editable dashboard product. A2UI is stronger
as a cross-framework rendering vocabulary and interaction protocol. MRP's advantage is narrower:
durable multi-producer composition with a least-privilege publication contract.

## Simple Boardstate Scenario

**Scenario:** A user asks Claude to build a sales dashboard.

1. The user connects an MCP client to `@boardstate/mcp` and opens Boardstate's served page or
   an MCP Apps view.
2. The user prompts, “Build a dashboard with revenue, pipeline, and recent opportunities.”
3. Claude calls Boardstate tools to create a tab and widgets.
4. The guarded `dashboard.*` control plane validates each mutation.
5. Boardstate atomically updates one board-state JSON document.
6. `<boardstate-view>`, implemented with Lit Web Components, receives the change and renders
   the dashboard.
7. The user drags widgets, edits the board, or approves a custom sandboxed widget through the
   same control plane.
8. Optional bindings read static, file, RPC, stream, computed, or approved MCP-tool data.

```mermaid
flowchart LR
  prompt["User prompt"] --> agent["LLM"]
  agent --> tools["Boardstate MCP tools"]
  tools --> control["dashboard.* control plane"]
  control --> document["One board JSON document"]
  document --> view["Lit boardstate-view"]
  view --> user["Interactive web or MCP Apps UI"]
  user --> control
```

The board is the product and the API. Multiple agents may contribute and provenance is
recorded, but the central abstraction remains mutations of one shared document rather than
independently replaceable producer resources.

Primary source: [Boardstate](https://github.com/100yenadmin/boardstate).

## Simple A2UI Scenario

**Scenario:** A travel application asks an agent to build a flight-selection flow.

1. The user enters, “Plan a trip to Tokyo,” in an application with an A2UI renderer.
2. The application sends the prompt and context to its agent server.
3. The agent may use only components and functions declared by the application's catalog.
4. The agent SDK validates and emits `createSurface`, `updateComponents`, and
   `updateDataModel` messages.
5. An ordered transport such as AG-UI, MCP, WebSocket, or SSE carries those messages.
6. The chosen native renderer maps the semantic catalog to React, Angular, Lit, Flutter,
   SwiftUI, Jetpack Compose, or Markdown UI.
7. The user selects a flight; the renderer returns a named action and selected data.
8. The agent sends updated components or data, and the native UI rerenders.

```mermaid
flowchart LR
  prompt["User prompt"] --> agent["Agent constrained by catalog"]
  agent --> messages["A2UI surface and data messages"]
  messages --> transport["AG-UI, MCP, WebSocket, SSE"]
  transport --> renderer["Native framework renderer"]
  renderer --> user["Application-native interactive UI"]
  user --> action["Action plus data context"]
  action --> agent
```

A2UI deliberately does not choose the scheduler, durable server store, generic dashboard
application, producer authorization model, or multi-producer conflict policy.

Primary sources: [A2UI v1.0](https://a2ui.org/specification/v1.0-a2ui/) and the
[A2UI project](https://github.com/a2ui-project/a2ui).

## Similarity and Distinction

| Concern                   | Boardstate                                                            | A2UI                                                      | MRP                                                       |
| ------------------------- | --------------------------------------------------------------------- | --------------------------------------------------------- | --------------------------------------------------------- |
| Primary operation         | Mutate one persistent board document                                  | Stream a surface component tree and data model            | Replace one producer-owned fragment                       |
| Ready UI                  | Lit web components, React wrappers, MCP Apps and product integrations | Native renderer SDKs embedded by an application developer | Generic Electron Desktop                                  |
| Human editing             | First-class shared control plane                                      | Application-defined                                       | Consumer-local hide and layout only                       |
| Custom UI                 | Approval-gated sandboxed HTML widgets                                 | Catalog-defined native components                         | Reviewed fixed semantic primitives                        |
| Durability                | Persistent board document and history                                 | Host/application responsibility                           | Latest canonical app snapshots                            |
| Multi-producer protection | Actor identity, grants, provenance, guarded document mutations        | Orchestrator/host responsibility                          | Stable fragment ownership and scoped producer credentials |
| Interaction               | Implemented board edits and governed actions                          | Implemented actions and typed function calls              | Navigation only; producer roundtrip deferred              |
| Renderer portability      | Web components and wrappers                                           | Strong multi-framework support                            | Electron only; second renderer planned                    |

## Implemented Gap Corrections

### Credential-bound producer ownership

Fragment ownership previously trusted the payload's `producerId` after validating a shared
relay key. That protected against accidental producer takeover but did not prove that the
caller owned the claimed identity.

`MRP_PRODUCER_API_KEYS` now binds publication credentials to exact producer IDs. A credential
assigned to one automation cannot publish as another producer, and a broad consumer key cannot
bypass the binding. See
[Scoped Producer Credentials](../features/components/mrp-relay/2026-12-09-scoped-producer-credentials.md).

### No false interaction acceptance

The Electron preload scaffold previously returned `accepted` without routing an event,
executing a domain mutation, or receiving a producer result. It now returns an explicit
rejection until the producer-authoritative route exists. This removes success-shaped behavior
without pretending to close the interaction gap.

## Prioritized Remaining Gaps

| Priority | Gap                                      | Why it matters                                                                               | Closure condition                                                                                                                                                   |
| -------: | ---------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|        1 | Producer-authoritative interaction route | Boardstate and A2UI already support real interactions; MRP currently has protocol types only | Relay validates ownership/action/payload/base sequence, reaches the owning producer, returns a correlated result, and broadcasts only persisted authoritative state |
|        2 | Second renderer and shared renderer core | A2UI's strongest advantage is proven framework portability                                   | A non-Electron renderer passes the same conformance fixtures without producer changes                                                                               |
|        3 | Capability negotiation and adaptation    | Advertising capabilities without relay use is not negotiation                                | Relay records negotiated capabilities and rejects or adapts unsupported scenes deterministically                                                                    |
|        4 | Public conformance fixtures              | External implementers need executable evidence, not prose                                    | Versioned producer, relay, and renderer fixtures run independently of the first-party clients                                                                       |
|        5 | Human-safe scene authoring               | Boardstate lets users and agents edit one board directly                                     | Add a narrow administrative scene-shell workflow without granting producers whole-dashboard mutation authority                                                      |
|        6 | Hosted identity and tenant isolation     | Static keys are insufficient for a public multi-tenant relay                                 | Short-lived scoped credentials, revocation, audit, quotas, and tenant boundaries                                                                                    |

## Architecture Decision

MRP should not copy Boardstate's whole-document mutation API or A2UI's component vocabulary
into core. It should preserve producer-isolated retained composition and interoperate at the
edges:

- an A2UI renderer adapter can map an MRP scene into A2UI surfaces while the relay remains the
  durable composition authority; and
- an MCP Apps or web client can host an MRP renderer without changing producer publication.

This keeps MRP's distinct authorization and durability boundary while reusing established
rendering ecosystems.
