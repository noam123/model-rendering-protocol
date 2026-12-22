# MRP Core Interaction Responsibility

**Status:** Fragment-level Play contracts implemented; managed-change proposal and apply
contracts remain deferred.
**Global feature:** [Producer-Authoritative Interactions](../README.md).

`@mrp/core` defines neutral interaction descriptors, fragment and element targets, strict
event/result envelopes, sequence correlation, and built-in action families in
`packages/mrp-core/src/types/primitive-types.ts`, `src/types/interaction-types.ts`, and
`src/types/message-types.ts`. `mrp.automation.run` is defined in
`src/types/interaction-types.ts:35`, its strict optional manual-reason payload is validated in
`src/types/interaction-schemas.ts:3`, and fragments may advertise interactions through
`src/types/scene-fragment-types.ts`.

Contracts carry stable element/item identity and producer-namespaced intent, never credentials,
domain destinations, or tool instructions. Accepted results do not make optimistic consumer
state authoritative; the producer must publish the next canonical fragment. Schema tests cover
validation, action values, sequence fields, and accepted/rejected results.

Implemented Play changes include:

- fragment-level interaction declarations and a fragment target in interaction events;
- the constrained well-known `mrp.automation.run` action;
- strict event/result parsing, exactly-one-target validation, and stable automation binding
  or configuration failure codes; and
- browser-safe access to the interaction constant through `@mrp/core/interactions`.

Planned core changes add:

- typed producer-specific configuration actions such as
  `workflow.my-work-items-summary.set-sort`;
- a proposal/result representation that can carry an exact reviewed automation-definition
  diff without exposing host credentials; and
- an apply request that references the proposal and expected automation revision.

`mrp.automation.run` is not a generic execute action. No core contract accepts arbitrary
prompt text, shell commands, tool instructions, or destinations. Persistent changes use typed
payloads, and applying a proposal must not invoke an authoring model again.

Tests in `packages/mrp-core/tests/types/message-types.test.ts` cover fragment-scoped Play,
exclusive targeting, and result validation. A neutral action label, complete row-action
presentation contract, and final proposal/apply message shapes remain deferred. See
[Automation Adapter and Managed Configuration](../../../../architecture/2026-12-16-automation-adapter-and-managed-configuration.md).
