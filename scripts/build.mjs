import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
mkdirSync("dist", { recursive: true });
for (const [format, outfile] of [
  ["esm", "dist/malkari-orderflow.js"],
  ["cjs", "dist/malkari-orderflow.cjs"],
  ["iife", "dist/malkari-orderflow.browser.js"],
])
  await build({
    entryPoints: ["src/index.ts"],
    bundle: true,
    format,
    outfile,
    globalName: format === "iife" ? "MalkariOrderflow" : undefined,
    target: "es2022",
    minify: true,
    sourcemap: false,
    banner: {
      js: "/*! Malkari Orderflow v0.1.0 | MIT | Sreenivasulu Malkari */",
    },
  });
execFileSync(process.execPath, ["node_modules/typescript/bin/tsc"], {
  stdio: "inherit",
});
for (const name of readdirSync("dist").filter((n) => n.endsWith(".d.ts")))
  writeFileSync(
    "dist/" + name.replace(/\.d\.ts$/, ".d.cts"),
    readFileSync("dist/" + name, "utf8").replace(
      /(['"])\.\/([a-z]+)\.js\1/g,
      "$1./$2.cjs$1",
    ),
  );
