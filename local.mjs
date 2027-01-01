import { seedDemo } from "./demo.mjs";
import { DatabaseSync } from "node:sqlite";
import { createServer } from "node:http";
import { readFileSync, mkdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import worker, { schedule } from "./worker.mjs";

export function database(path = ":memory:") {
  const db = new DatabaseSync(path);
  db.exec(readFileSync(new URL("schema.sql", import.meta.url), "utf8"));
  // Safe additive migration for pre-existing local SQLite files
  const ensureCol = (table, col, def) => {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all();
    if (!cols.some((c) => c.name === col)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
    }
  };
  ensureCol("workspaces", "intake_token", "TEXT");
  ensureCol("accounts", "phone", "TEXT NOT NULL DEFAULT ''");
  ensureCol("accounts", "assignee", "TEXT");
  ensureCol("payments", "deal", "TEXT");
  ensureCol("rules", "target", "TEXT NOT NULL DEFAULT ''");
  ensureCol("tasks", "assignee", "TEXT");
  ensureCol("deals", "assignee", "TEXT");
  ensureCol("deals", "lost_reason", "TEXT NOT NULL DEFAULT ''");
  ensureCol("deals", "created", "INTEGER NOT NULL DEFAULT 0");
  ensureCol("deals", "updated", "INTEGER NOT NULL DEFAULT 0");
  ensureCol("deals", "closed_at", "INTEGER");
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS workspaces_by_intake ON workspaces(intake_token) WHERE intake_token IS NOT NULL");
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
      if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/lead/")) {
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
      const file =
        url.pathname === "/" || url.pathname.startsWith("/invite/")
          ? "index.html"
          : url.pathname.slice(1);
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
  if (existsSync(".dev.vars")) process.loadEnvFile(".dev.vars");
  const env = {
    ...process.env,
    DB: database(".data/crm.sqlite"),
  };
  server(env, 8789).listen(8789, "127.0.0.1", () => {
    console.log("BLACK CRM · http://127.0.0.1:8789");
    const tick = () =>
      schedule(env).catch(() => console.error("Scheduled run failed"));
    tick();
    setInterval(tick, 900000);
  });
}
