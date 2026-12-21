import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { EXTENSION_MANIFEST } from "../src/extension-manifest.mjs";

const packageDirectory = fileURLToPath(new URL("..", import.meta.url));
const distDirectory = path.join(packageDirectory, "dist");

await rm(distDirectory, { recursive: true, force: true });
await mkdir(distDirectory, { recursive: true });

await build({
  entryPoints: [path.join(packageDirectory, "src", "extension.mjs")],
  outfile: path.join(distDirectory, "extension.mjs"),
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  sourcemap: true,
  external: ["@microsoft/copilot-sdk/extension"],
  banner: {
    js: 'import { createRequire } from "node:module";\nconst require = createRequire(import.meta.url);',
  },
});

await writeFile(path.join(distDirectory, "extension.json"), `${JSON.stringify(EXTENSION_MANIFEST, null, 2)}\n`, "utf8");
