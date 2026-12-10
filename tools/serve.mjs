#!/usr/bin/env node
/**
 * tools/serve.mjs
 * 本地预览用的静态服务器（零依赖）。页面通过 fetch 读取 data/issues.json，
 * 浏览器不允许 file:// 下的这种请求，所以本地看效果需要走 http。
 *
 * 用法：
 *   node tools/serve.mjs          # http://localhost:4173/
 *   PORT=8080 node tools/serve.mjs
 *
 * 只用于本地预览，线上由 GitHub Pages 托管 .github/workflows/pages.yml 的产物。
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = Number(process.env.PORT) || 4173;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8"
};

const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url || "/").split("?")[0]);
  let rel = url === "/" ? "index.html" : url.replace(/^\/+/, "");
  const file = path.resolve(ROOT, rel);

  if (!file.startsWith(ROOT + path.sep) && file !== path.join(ROOT, "index.html")) {
    res.writeHead(403, { "content-type": "text/plain; charset=utf-8" });
    return res.end("403 Forbidden");
  }

  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      return res.end("404 Not Found: " + rel);
    }
    res.writeHead(200, {
      "content-type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream",
      "cache-control": "no-store"
    });
    fs.createReadStream(file).pipe(res);
  });
});

server.listen(PORT, () => {
  console.log(`预览地址：http://localhost:${PORT}/`);
  console.log("（内容改动后先运行 node tools/build.mjs，再刷新页面）");
});
