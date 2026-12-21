---
name: organize-feature-documentation
description: Create or update MRP feature records in the ownership-based docs/features hierarchy, including global cross-component overviews and component-specific architecture records.
---

# Organize Feature Documentation

Use this skill whenever a new feature or material feature change needs documentation under
`docs/features/`, or when an existing record must be mapped to its implementation owners.

## Date-Prefixed Names

Give every new document a creation-date prefix in ISO `YYYY-MM-DD` format so directory
listings sort chronologically. Use `YYYY-MM-DD-<document-name>.md`, for example
`2026-11-23-durable-relay-storage.md`.

For cross-component records that require the filename `README.md`, prefix the shared
feature directory instead: `YYYY-MM-DD-<feature-name>/`. Keep the global and component
`README.md` filenames and component directory names unchanged.
Documentation indexes also retain their conventional `README.md` filenames.

Use the creation date in the user's local timezone, and preserve that prefix when updating
a document. Do not rename existing documents solely to add a date unless requested.
For requested migrations, use the earliest creation date available in Git history;
use the local creation date for new, uncommitted documents.
When a document is renamed, update every inbound link and index entry.

## Required Workflow

1. Read `docs/features/README.md`, the feature implementation, tests, and related architecture
   records before choosing a location.
2. Identify every workspace that owns implementation or operational behavior. Use directory
   names as component IDs: `mrp-core`, `mrp-relay`, `mrp-mcp-service`, `mrp-producer-sdk`,
   `mrp-app-manager`, `mrp-app-manager-mcp-service`, `mrp-credential-store`,
   `github-copilot`, `electron-sdk`, or `desktop-app`.
3. Classify the feature:
   - One implementation owner: create
     `docs/features/components/<component-name>/YYYY-MM-DD-<feature-name>.md`.
   - Multiple implementation owners: create
     `docs/features/cross-component/YYYY-MM-DD-<feature-name>/README.md` and
     `docs/features/cross-component/YYYY-MM-DD-<feature-name>/<component-name>/README.md`
     for every owner, using the same creation-date prefix.
4. Update `docs/features/README.md` and every inbound or related-document link.
5. Verify that no obsolete flat feature record or broken relative link remains.

## Global Cross-Component Record

The feature-level `README.md` is the authoritative end-to-end contract. Include:

- status and owner boundary;
- user-visible and protocol behavior;
- an ownership table linking every component record;
- implemented and explicitly deferred scope;
- end-to-end data flow and important architecture decisions;
- safety constraints and failure behavior;
- configuration and operational requirements;
- validation coverage; and
- follow-up work linked to related feature and architecture records.

Do not duplicate package-level implementation detail in the global record.

## Component Record

Each component `README.md` must include:

- component status and precise responsibility;
- public inputs, outputs, and dependencies;
- implementation design with citations to relevant source files;
- invariants, security boundaries, and failure behavior;
- configuration or runtime requirements;
- component-specific automated and manual validation; and
- deferred work and links back to the global record.

Do not create a component record for a package that merely consumes a stable public contract
without feature-specific implementation or operational ownership.

## Boundaries

Keep cross-feature design in `docs/architecture/`, procedures in `docs/setup/`, roadmap content
in `docs/planning/`, and historical material in `docs/reference/`. Feature records describe
durable behavior and ownership, not temporary task progress.
