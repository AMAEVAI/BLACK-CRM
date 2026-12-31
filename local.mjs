import { seedDemo } from "./demo.mjs";
import { DatabaseSync } from "node:sqlite";
import { createServer } from "node:http";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import worker, { schedule } from "./worker.mjs";
export function database(path = ":memory:") {
  const db = new DatabaseSync(path);
  db.exec(readFileSync(new URL("schema.sql", import.meta.url), "utf8"));
  return {
    prepare(text) {
      const q = db.prepare(text);
      return {
        bind(...values) {
          return {
            first: () => q.get(...values),
            all: () => ({ results: q.all(...values) }),
            run: () => ({ meta: q.run(...values) }),
          };
        },
      };
    },
    batch(stmts) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const results = stmts.map((s) => s.run());
        db.exec("COMMIT");
        return results;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
    close: () => db.close(),
  };
}
export function server(env, port) {
  let sample;
  const localEnv = {
    __proto__: env,
    demoSpace(reset = false) {
      if (reset || !sample) {
        const fresh = seedDemo(database);
        sample?.close();
        sample = fresh;
      }
      return sample;
    },
  };
  const service = createServer(async (req, res) => {
    try {
      if (req.headers.host !== "127.0.0.1:" + port) {
        res.writeHead(403).end();
        return;
      }
      const url = new URL(req.url, "http://127.0.0.1:" + port);
      if (url.host !== req.headers.host) {
        res.writeHead(400).end();
        return;
      }
      if (url.pathname.startsWith("/api/")) {
        let parts = [],
          size = 0;
        for await (const buf of req) {
          size += buf.length;
          if (size > 260000) {
            res.writeHead(413).end();
            return;
          }
          parts.push(buf);
        }
        const response = await worker.fetch(
          new Request(url, {
            method: req.method,
            headers: req.headers,
            body: size ? Buffer.concat(parts) : undefined,
          }),
          localEnv,
        );
        res.writeHead(response.status, Object.fromEntries(response.headers));
        res.end(Buffer.from(await response.arrayBuffer()));
        return;
      }
      const file = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
      if (!/^[a-z0-9.-]+\.(js|html|css|svg|woff2)$/.test(file)) {
        res.writeHead(404).end();
        return;
      }
      const data = readFileSync(new URL("public/" + file, import.meta.url));
      res.writeHead(200, {
        "Content-Type": {
          html: "text/html",
          js: "text/javascript",
          css: "text/css",
          svg: "image/svg+xml",
          woff2: "font/woff2",
        }[file.split(".").pop()],
        "Cache-Control": "no-store",
        "Content-Security-Policy":
          "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      });
      res.end(data);
    } catch {
      res.writeHead(400).end();
    }
  });
  service.on("close", () => sample?.close());
  return service;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.chdir(fileURLToPath(new URL(".", import.meta.url)));
  process.umask(0o077);
  mkdirSync(".data", { recursive: true });
  if (!existsSync(".data/owner.key"))
    writeFileSync(".data/owner.key", randomBytes(32).toString("hex"), {
      flag: "wx",
    });
  if (existsSync(".dev.vars")) process.loadEnvFile(".dev.vars");
  const env = {
    ...process.env,
    OWNER_KEY: readFileSync(".data/owner.key", "utf8").trim(),
    DB: database(".data/crm.sqlite"),
  };
  server(env, 8789).listen(8789, "127.0.0.1", () => {
    console.log(
      "BLACK CRM · http://127.0.0.1:8789\nOwner key file: .data/owner.key",
    );
    if (process.stdout.isTTY) console.log("Private access key:", env.OWNER_KEY);
    const tick = () =>
      schedule(env).catch(() => console.error("Scheduled run failed"));
    tick();
    setInterval(tick, 900000);
  });
}
