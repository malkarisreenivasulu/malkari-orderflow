import { readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
const files = readdirSync("tests")
  .filter((name) => name.endsWith(".test.ts"))
  .map((name) => `tests/${name}`);
execFileSync(process.execPath, ["--import", "tsx", "--test", ...files], {
  stdio: "inherit",
});
