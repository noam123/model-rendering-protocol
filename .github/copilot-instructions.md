# Repository Instructions

## Feature Documentation

Every new feature or material change to an existing feature must have an ownership-mapped
record under `docs/features/`:

- single-component features use
  `docs/features/components/<component-name>/YYYY-MM-DD-<kebab-case-feature-name>.md`;
- cross-component features use
  `docs/features/cross-component/YYYY-MM-DD-<kebab-case-feature-name>/README.md` plus
  `<component-name>/README.md` for each implementation owner.

Prefix documentation filenames with their creation date (`YYYY-MM-DD-`) and preserve it
when updating content. For cross-component features, prefix the shared feature directory
instead; retain conventional `README.md` entry points and documentation indexes.

Create or update that record in the same change as the implementation. It must state:

- status and owner boundary;
- user-visible and protocol behavior;
- implemented scope and explicitly deferred scope;
- important architecture decisions and safety constraints;
- configuration and operational requirements;
- validation coverage; and
- follow-up work with links to related feature and architecture documents.

Use `.github/skills/organize-feature-documentation/SKILL.md` to classify ownership, create the
required global and component records, update the feature index, and repair related links.

Do not use feature records as temporary task notes. Keep durable cross-feature design in
`docs/architecture/`, setup procedures in `docs/setup/`, roadmap material in
`docs/planning/`, and historical/reference material in `docs/reference/`.
