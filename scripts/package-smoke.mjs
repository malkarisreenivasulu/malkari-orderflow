import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const tar = JSON.parse(
  execFileSync(npm, ["pack", "--json"], {
    encoding: "utf8",
    shell: process.platform === "win32",
  }),
)[0].filename;
const root = mkdtempSync(join(tmpdir(), "malkari-orderflow-consumer-"));
try {
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({ private: true, type: "module" }),
  );
  execFileSync(
    npm,
    ["install", "--ignore-scripts", "--no-audit", "--no-fund", resolve(tar)],
    { cwd: root, stdio: "inherit", shell: process.platform === "win32" },
  );
  writeFileSync(
    join(root, "smoke.mjs"),
    `import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {OrderflowStore,version} from 'malkari-orderflow';const cjs=createRequire(import.meta.url)('malkari-orderflow');assert.equal(typeof OrderflowStore,'function');assert.equal(cjs.version,version);assert.equal(typeof cjs.OrderflowStore,'function');`,
  );
  execFileSync(process.execPath, ["smoke.mjs"], {
    cwd: root,
    stdio: "inherit",
  });
  writeFileSync(
    join(root, "check.ts"),
    `import {OrderflowStore,type Recording} from 'malkari-orderflow';const calculate=(d:Recording)=>new OrderflowStore(d.tickSize);void calculate;`,
  );
  execFileSync(
    process.execPath,
    [
      resolve("node_modules/typescript/bin/tsc"),
      "--noEmit",
      "--strict",
      "--target",
      "ES2022",
      "--module",
      "NodeNext",
      "--moduleResolution",
      "NodeNext",
      join(root, "check.ts"),
    ],
    { cwd: root, stdio: "inherit" },
  );
  writeFileSync(
    join(root, "check.cts"),
    `import core = require('malkari-orderflow');const x:core.FlowEvent={id:'gap',ts:1796010300000,type:'gap',reason:'fixture'};void x;void core.OrderflowStore;`,
  );
  execFileSync(
    process.execPath,
    [
      resolve("node_modules/typescript/bin/tsc"),
      "--noEmit",
      "--strict",
      "--target",
      "ES2022",
      "--module",
      "NodeNext",
      "--moduleResolution",
      "NodeNext",
      join(root, "check.cts"),
    ],
    { cwd: root, stdio: "inherit" },
  );
  console.log(
    "Fresh packed consumer: ESM, CommonJS and TypeScript checks passed.",
  );
} finally {
  rmSync(root, { recursive: true, force: true });
  rmSync(tar, { force: true });
}
