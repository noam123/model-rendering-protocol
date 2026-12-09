# Contributing to MRP

MRP is an experimental, local-first runtime for composing retained UI fragments from
independent automation producers. Contributions should preserve its domain-neutral protocol
and explicit producer/relay/consumer ownership boundaries.

## Development setup

Requirements:

- Node.js 20 or later
- npm 10 or later

```bash
npm ci
npm test
```

Use the [local quick start](./docs/setup/2026-11-12-quick-start.md) for profile, relay, MCP,
and Desktop setup.

## Making changes

- Keep MRP independent of specific source systems such as ADO, Teams, or ECS.
- Do not add domain-source calls to MRP services; producers supply already-collected data.
- Preserve type safety and add focused tests for new behavior.
- Run `npm test`, `npm run typecheck`, and `npm exec -- prettier --check .` before opening a
  pull request.
- Never commit credentials, local profiles, session exports, generated state, or `.env`
  files.

Material feature changes require ownership-mapped documentation under `docs/features/`.
Cross-feature architecture belongs in `docs/architecture/`; setup procedures belong in
`docs/setup/`; roadmap changes belong in `docs/planning/`.

## Pull requests

Describe the user-visible or protocol behavior, implementation ownership, safety boundaries,
validation performed, and deferred scope. Keep changes focused and avoid combining unrelated
refactors.

By submitting a contribution, you agree that it is licensed under the
[Apache License 2.0](./LICENSE).

## Security

Follow [SECURITY.md](./SECURITY.md) for vulnerability reports. Do not disclose unpatched
security issues in public issues or pull requests.
