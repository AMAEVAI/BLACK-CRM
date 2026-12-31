import { chromium } from "playwright";
import { database, server } from "./local.mjs";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const env = { DB: database(), OWNER_KEY: randomBytes(32).toString("hex") };
env.vault = {
  save(provider, value) {
    env.STRIPE_KEY = value?.STRIPE_KEY;
  },
};
env.transport = async () => Response.json({ data: [] });
const d1 = process.argv.includes("--d1");
const local = d1 ? null : server(env, 8983).listen(8983, "127.0.0.1");
const b = await chromium.launch();
try {
  const p = await b.newPage({
    viewport: { width: 1440, height: 900 },
    reducedMotion: "reduce",
  });
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e);
    console.error(e.message);
  });
  p.setDefaultTimeout(7500);
  const click = (a) =>
    p
      .locator('[data-a="' + a + '"]:visible')
      .first()
      .click();
  const input = (key, v) => p.fill('dialog [name="' + key + '"]', v);
  const submit = async () => {
    await p.locator("dialog form button:not([type=button])").click();
    await p.waitForSelector("body:not(.loading)");
  };
  await p.goto(d1 ? "http://127.0.0.1:8892/" : "http://127.0.0.1:8983/");
  await p.fill(
    "#login [name=key]",
    d1 ? readFileSync(".dev.vars", "utf8").trim().split("=")[1] : env.OWNER_KEY,
  );
  await p.click("#login button");
  await p.waitForSelector(".p0");
  if (!d1) {
    await click("space");
    await p.waitForSelector(".demo");
    await p.getByText("Welcome, Mira").waitFor();
  }
  for (const w of [1440, 390]) {
    await p.setViewportSize({ width: w, height: 900 });
    for (let i = 0; i < 8; i++) {
      await click("go:" + i);
      await p.waitForSelector(".p" + i);
      assert.equal(
        await p.evaluate(() => document.body.scrollWidth),
        w,
        "page " + i + " width",
      );
      if (process.env.CAPTURE)
        await p.screenshot({ path: "../crm-" + w + "-" + i + ".png" });
    }
  }
  await p.setViewportSize({ width: 1440, height: 900 });
  if (!d1) {
    await click("go:1");
    const first = p.locator(".lane").first().locator(".deal").first();
    const label = await first.evaluate((el) => el.firstChild.textContent);
    await first.dragTo(p.locator(".lane").nth(1));
    await p.waitForSelector("body:not(.loading)");
    assert.equal(
      await p.locator(".lane").nth(1).locator(".deal").count(),
      4,
      label,
    );
    await click("taskfilter:1");
    assert.equal(await p.locator("#tasktable tbody tr").count(), 2);
    await click("go:0");
    await click("clients");
    await click("account:0");
    await click("newcontact:0");
    await input("name", "Test Person");
    await input("phone", "555-0101");
    await submit();
    if (process.env.CAPTURE) await p.screenshot({ path: "../account.png" });
    await p.getByText("Test Person").waitFor();
    await click("activity:0");
    await input("body", "Confirmed demo call");
    await submit();
    await p.getByText("Confirmed demo call").waitFor();
    await click("close");
    await click("go:3");
    await p.fill("textarea", "pipeline");
    await p.press("textarea", "Enter");
    await p.getByText(/open deals worth/).waitFor();
    await click("go:7");
    await click("resetdemo");
    await submit();
    await click("space");
    await p.waitForSelector(".live");
    await click("go:1");
    assert.equal(await p.locator(".deal").count(), 0);
    await click("taskfilter:0");
  }
  await click("go:5");
  await click("newrule");
  await input("name", "Follow up");
  await submit();
  await click("go:0");
  await click("account");
  await input("name", "QA <sample>");
  await input("health", "40");
  await submit();
  await click("job:0");
  await click("approve:0");
  await p.waitForSelector("body:not(.loading)");
  await click("go:1");
  await p
    .locator("#tasktable")
    .getByText("Follow up · QA <sample>")
    .first()
    .waitFor();
  await click("deal");
  await input("name", "Sale");
  await input("value", "500");
  await submit();
  await click("deal:0");
  await p.selectOption("dialog select[name=stage]", "Won");
  await submit();
  assert.equal(await p.locator(".lane").nth(3).locator(".deal").count(), 1);
  await click("status:0");
  await p.waitForSelector("body:not(.loading)");
  await click("go:2");
  await click("payment");
  await input("value", "41.73");
  await input("memo", "Check");
  await submit();
  await click("go:6");
  await click("generate");
  await submit();
  await p.reload();
  await p.waitForSelector(".p6");
  await p.getByText("$41.73", { exact: true }).first().waitFor();
  await click("go:7");
  if (!d1) {
    await click("provider:Stripe");
    await input("secret", "rk_test_sample");
    await submit();
    await p.getByText("Test key", { exact: true }).waitFor();
    await click("provider:Stripe");
    assert.equal(await p.locator("dialog input").inputValue(), "");
    await click("checkSaved");
    await p.getByText("Stripe verified successfully.").waitFor();
    await click("disconnect:Stripe");
    await submit();
    assert.match(
      await p.locator('[data-a="provider:Stripe"]').innerText(),
      /Connect/,
    );
  }
  await click("member");
  await input("name", "Viewer");
  await submit();
  await p.waitForSelector("dialog code");
  await click("close");
  await click("logout");
  await p.waitForSelector("#login");
  assert.deepEqual(errors, []);
  console.log(
    "Passed: login, 8 pages at 2 widths, workflow approval, task completion, payment, persisted report, member key and logout",
  );
} finally {
  await b.close();
  local?.close();
  env.DB.close();
}
