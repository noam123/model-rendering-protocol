# MRP Core Interaction Responsibility

**Status:** Base contracts implemented; row-action presentation metadata remains deferred.  
**Global feature:** [Producer-Authoritative Interactions](../README.md).

`@mrp/core` defines neutral interaction descriptors, event envelopes, result envelopes,
sequence correlation, and built-in action families in
`packages/mrp-core/src/types/primitive-types.ts`, `src/types/interaction-types.ts`, and
`src/types/message-types.ts`.

Contracts carry stable element/item identity and producer-namespaced intent, never credentials,
domain destinations, or tool instructions. Accepted results do not make optimistic consumer
state authoritative; the producer must publish the next canonical fragment. Schema tests cover
validation, action values, sequence fields, and accepted/rejected results. A neutral action
label and complete row-action presentation contract remain deferred.
