import http from "node:http";
import { stat } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { resolve, extname } from "node:path";
const root = resolve(import.meta.dirname, "..");
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".jpg": "image/jpeg",
  ".mp4": "video/mp4",
  ".txt": "text/plain; charset=utf-8",
};
const server = http.createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    if (
      !/^\/(index\.html|(?:assets|css|js|films)\/[a-zA-Z0-9_-]+\.(?:css|js|jpg|svg|txt|woff2|mp4))?$/.test(
        path,
      )
    )
      throw Error();
    if (["/js/demo-data.js", "/js/campaign-data.js", "/js/new-missions.js"].includes(path))
      throw Error();
    const file = resolve(root, path === "/" ? "index.html" : path.slice(1));
    const { size } = await stat(file);
    const headers = {
      "Content-Type": types[extname(file)],
      "Cache-Control": "no-store",
      "Accept-Ranges": "bytes",
    };
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || "");
    const start = range ? Number(range[1]) : 0;
    const end = range?.[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
    if (start > end) {
      res.writeHead(416, { "Content-Range": "bytes */" + size });
      return res.end();
    }
    if (range) headers["Content-Range"] = "bytes " + start + "-" + end + "/" + size;
    headers["Content-Length"] = end - start + 1;
    res.writeHead(range ? 206 : 200, headers);
    if (req.method === "HEAD") return res.end();
    const stream = createReadStream(file, { start, end });
    stream.on("error", () => res.destroy());
    res.on("close", () => stream.destroy());
    stream.pipe(res);
  } catch {
    res.writeHead(404);
    res.end("Not found");
  }
});
let port = Number(process.env.PORT || 4173);
server.on("error", (e) => {
  if (e.code !== "EADDRINUSE" || !port) throw e;
  port = 0;
  server.listen(port, "127.0.0.1");
});
server.on("listening", () => console.log("SafeNet http://127.0.0.1:" + server.address().port + "/"));
server.listen(port, "127.0.0.1");
