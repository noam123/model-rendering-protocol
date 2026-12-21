# Producer SDK Responsibility

**Status:** Implemented for fragment publication.  
**Global feature:** [Local Automation MCP Flow](../README.md).

`@mrp/producer-sdk` owns typed fragment validation, authenticated relay requests, bounded
retry, and receipt parsing. The client implementation is in
`packages/mrp-producer-sdk/src/client.ts`, with its public surface exported by `src/index.ts`.

The SDK receives already-collected semantic fragment data. It does not collect source data,
select app profiles, compose scenes, or hide relay failures behind success-shaped results.
Retries are bounded to safe transport cases, and errors retain enough endpoint and response
context for diagnosis without exposing secrets. Invalid-request relay details are bounded,
control-character-normalized, and credential-redacted before they are surfaced.
`tests/client.test.ts` covers payload validation, authorization headers, retry behavior,
sanitized rejection detail, and receipt handling.
