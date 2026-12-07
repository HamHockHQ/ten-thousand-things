// Standalone bundle for the Ten Thousand Things app: bundles web-src
// (the dial tracker UI + local action engine) into ../www, which
// Capacitor syncs into the iOS project.
//
// This mirrors the Hatch space client build (Bun.build + the Tailwind
// plugin, production React, hashed asset names, and the same ./assets/
// URL fix-up) but is a plain app build — it does not publish or touch
// the Muse space artifact.
import { rm } from "node:fs/promises";
import { basename } from "node:path";
import tailwindPlugin from "bun-plugin-tailwind";

const OUTDIR = "./www";

await rm(OUTDIR, { force: true, recursive: true });

const result = await Bun.build({
  entrypoints: ["./web-src/index.html"],
  outdir: OUTDIR,
  minify: true,
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
  },
  naming: {
    asset: "assets/[name]-[hash].[ext]",
    chunk: "assets/[name]-[hash].[ext]",
    entry: "[name].[ext]",
  },
  plugins: [tailwindPlugin],
});

if (!result.success) {
  for (const log of result.logs) {
    console.error(log);
  }
  throw new Error("build failed; see logged diagnostics");
}

// Bun writes imported assets under assets/ but emits bare ./<name>-<hash>
// URLs for them; re-prefix those to ./assets/<name>-<hash> (same fix-up
// the space build applies).
const assetFiles = result.outputs
  .filter((output) => output.kind === "asset")
  .map((output) => basename(output.path));
for (const output of result.outputs) {
  if (!/\.(js|css|html)$/.test(output.path)) continue;
  let text = await output.text();
  let changed = false;
  for (const name of assetFiles) {
    const bare = `./${name}`;
    if (text.includes(bare)) {
      text = text.split(bare).join(`./assets/${name}`);
      changed = true;
    }
  }
  if (changed) {
    await Bun.write(output.path, text);
  }
}

console.log(`Built ${result.outputs.length} outputs into ${OUTDIR}/`);
