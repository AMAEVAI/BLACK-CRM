import { database, server } from "./local.mjs";
import { createInterface } from "node:readline";
import { once } from "node:events";
import { schedule, applyConnections } from "./worker.mjs";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
process.umask(0o077);
if (!existsSync("owner.key"))
  writeFileSync("owner.key", randomBytes(32).toString("hex"), { flag: "wx" });
if (existsSync(".dev.vars")) process.loadEnvFile(".dev.vars");
const env = {
  ...process.env,
  OWNER_KEY: readFileSync("owner.key", "utf8").trim(),
  DB: database("crm.sqlite"),
};
// Only the native parent can read or write the Keychain item.
const input = createInterface({ input: process.stdin });
input.on("close", () => process.exit());
const first = once(input, "line");
let records = JSON.parse((await first)[0]);
if (records !== null) {
  applyConnections(env, records);
  let saving = false;
  env.vault = {
    async save(provider, values) {
      const error = Object.assign(
        Error("Could not save to macOS Keychain. Please retry."),
        { status: 503 },
      );
      if (saving) throw error;
      saving = true;
      try {
        const next = { ...records, [provider]: values };
        const ack = once(input, "line");
        console.log("SAVE " + JSON.stringify(next));
        if ((await ack)[0] !== "OK") throw error;
        records = next;
        applyConnections(env, records);
      } finally {
        saving = false;
      }
    },
  };
} else env.keychainLocked = true;
const srv = server(env, 8789);
srv.on("error", (err) => process.exit(err.code === "EADDRINUSE" ? 48 : 1));
srv.listen(8789, "127.0.0.1", () => {
  console.log("READY");
  const tick = () =>
    schedule(env).catch(() => console.error("Scheduled run failed"));
  tick();
  setInterval(tick, 900000);
});
