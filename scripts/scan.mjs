import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
const skip = new Set([".git", "node_modules", "dist", "site-dist"]);
const hits = [];
let count = 0;
const rules = [
  ["private key", /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  [
    "GitHub token",
    /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})\b/,
  ],
  ["AWS access key", /\bAKIA[0-9A-Z]{16}\b/],
  [
    "assigned secret",
    /(?:api[_-]?key|api[_-]?secret|access[_-]?token|password)\s*[=:]\s*['"][A-Za-z0-9+\/_=-]{20,}['"]/i,
  ],
];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (
      skip.has(name) ||
      /\.(png|pdf|tgz|zip)$/.test(name) ||
      name === "package-lock.json"
    )
      continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else {
      count++;
      const text = readFileSync(path, "utf8");
      for (const [label, pattern] of rules)
        if (pattern.test(text)) hits.push(`${path}: ${label}`);
    }
  }
}
walk(".");
if (hits.length) {
  console.error(hits.join("\n"));
  process.exitCode = 1;
} else
  console.log(
    `No high-confidence secret patterns found in ${count} source/documentation files. Heuristic scan; review is still required.`,
  );
