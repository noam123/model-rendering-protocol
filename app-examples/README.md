# MRP App Examples

This directory is the home for small reference applications that consume the same MRP scenes
through different hosts:

```text
app-examples/
├── desktop-electron/  # Electron reference app
├── web/               # Browser reference app
├── mcp-app/           # MCP App reference surface
└── README.md
```

The application directories are planned. Each example will use the shared MRP protocol and
render equivalent scene data without changing producer publication semantics.

## Planned App Bootstrap

When multiple consumer targets are available, app creation will ask for:

1. **Consumer target:** Desktop, Web, or MCP App. Desktop is the default.
2. **Starter layout:**
   - Overview with optional producer-owned detail scenes (default);
   - one scene; or
   - empty/custom.

The default creates an empty Overview scene shell, not synthetic widgets. Connecting the
first automation adds its summary fragment and, when useful, a dedicated detail scene. Every
consumer must preserve the same app, scene, fragment, and producer ownership semantics.

## Bootstrap an Example Automation

Before building a consumer, verify the local MRP flow with a read-only automation:

1. Complete the repository [Quick Start](../README.md#quick-start).
2. Open Copilot in a repository with issues and pull requests.
3. Paste this prompt:

   > Create a read-only automation named **Repository Activity Summary** that runs every
   > weekday at 9:00 AM. It should collect the open issues and pull requests in this
   > repository, then produce its normal Markdown report with:
   >
   > - the total number of open issues;
   > - the total number of open pull requests; and
   > - a table of the ten least recently updated items with type, title, author, updated
   >   time, and source URL.
   >
   > Do not modify issues, pull requests, labels, assignments, or comments.
   >
   > After creating the automation, use the `connect-automation-to-mrp` skill to add MRP as
   > an additional output. Select or create an MRP app profile. Publish a concise issue and
   > pull-request count to the app's Overview scene and publish the item table to a
   > **Repository Activity** detail scene. Use only data the automation already collected.
   > Preserve its original behavior, prompt, schedule, model, workspace, normal output, and
   > source-call budget. Do not trigger the automation until I approve a test run.

4. Review the proposed automation and MRP mapping, then approve a test run.
5. Confirm the normal report succeeds, the result reports `MRP: delivered`, and the Overview
   and Repository Activity scenes appear in the running consumer.

Future examples should document only consumer-specific setup. They must reuse this producer
flow and must not introduce host-specific fields into MRP fragments.
