# Desktop App Lifecycle Responsibility

**Status:** Implemented and locally accepted as host integration.
**Global feature:** [Minimal Fragment Lifecycle Slice](../README.md).

MRP Desktop supplies neutral resources and passes producer and administrator connection values
to the Electron SDK from `apps/desktop/src/main.ts`. Profile-aware launch resolution in
`apps/desktop/src/profile-launch-utils.ts` keeps the administrator secret in Electron main and keeps
local hidden-fragment state isolated by profile.

The app owns product policy and confirmation presentation, not canonical lifecycle decisions.
It must not infer deletion from producer silence or brand the reusable SDK with product-specific
assets. Build and profile-launch coverage verify option propagation and state isolation.
Automated reconciliation and product-specific lifecycle workflows remain outside this app.

Local acceptance launched the profile-selected `dev-cockpit` app with a separate administrator
credential supplied at process launch. Hide, restore, and confirmed removal succeeded without
putting that credential in renderer state or the app profile.
