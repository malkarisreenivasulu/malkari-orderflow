import { existsSync } from "node:fs";
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { chromium, webkit } from "playwright";
export async function testHost() {
  const root = resolve("site-dist"),
    mime = {
      ".html": "text/html",
      ".js": "text/javascript",
      ".css": "text/css",
      ".svg": "image/svg+xml",
      ".png": "image/png",
      ".md": "text/plain",
    };
  const server = createServer(async (req, res) => {
    try {
      const pathname = decodeURIComponent(
          new URL(req.url, "http://localhost").pathname,
        ),
        path = resolve(root, "." + pathname);
      if (path !== root && !path.startsWith(root + sep)) {
        res.writeHead(403).end();
        return;
      }
      const file = (await stat(path)).isDirectory()
        ? resolve(path, "index.html")
        : path;
      res.writeHead(200, {
        "Content-Type": mime[extname(file)] ?? "application/octet-stream",
      });
      res.end(await readFile(file));
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return {
    base: process.env.DEMO_URL ?? `http://127.0.0.1:${server.address().port}/`,
    close: () => new Promise((r) => server.close(r)),
  };
}
export async function testBrowser() {
  const engine = process.env.PLAYWRIGHT_BROWSER ?? "chromium";
  return engine === "webkit"
    ? webkit.launch()
    : chromium.launch({
        executablePath:
          process.env.CHROME_PATH ??
          (process.platform === "darwin" &&
          existsSync(
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
          )
            ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
            : undefined),
      });
}
