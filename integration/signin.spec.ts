import { fork } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { Pool } from "pg";

test("sign up, save, revoke the JWT, log back in and delete an account", async ({
  page,
  request,
}, info) => {
  const url = URL.parse(process.env.TEST_DATABASE_URL ?? "");
  if (
    !url ||
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
    url.pathname !== "/inferwise_test" ||
    url.search ||
    url.hash ||
    !["postgresql:", "postgres:"].includes(url.protocol)
  )
    throw Error("Expected isolated local inferwise_test");
  const db = new Pool({ connectionString: url.href });
  const schema = `login_${randomBytes(12).toString("hex")}`;
  await db.query(`CREATE SCHEMA ${schema}`);
  try {
    const migration =
      (await readFile("db/003_accounts.sql", "utf8")) +
      (await readFile("db/004_passwords.sql", "utf8"));
    await db.query(`BEGIN; SET LOCAL search_path TO ${schema};${migration}; COMMIT;`);
    url.searchParams.set("options", `-c search_path=${schema}`);
    const origin = "http://127.0.0.1:3178";
    const proc = fork(
      resolve("node_modules/next/dist/bin/next"),
      ["start", "--port", "3178", "--hostname", "127.0.0.1"],
      {
        silent: true,
        env: {
          ...process.env,
          VERCEL: "0",
          NODE_ENV: "production",
          SITE_URL: origin,
          INFERWISE_AI_ENABLED: "false",
          INFERWISE_EMAIL_ENABLED: "false",
          RESEND_API_KEY: "",
          RESEND_FROM: "",
          JWT_SECRET: randomBytes(48).toString("hex"),
          DATABASE_URL: url.href,
          RATE_LIMIT_SECRET: randomBytes(32).toString("hex"),
          NEXT_TELEMETRY_DISABLED: "1",
        },
      },
    );
    const password = randomBytes(24).toString("hex");
    const email = "reader@example.invalid";
    try {
      const endpoint = `${origin}/api/account`;
      await expect
        .poll(
          async () => {
            try {
              return (await request.get(endpoint, { timeout: 1000 })).status();
            } catch {
              return 0;
            }
          },
          { timeout: 18000 },
        )
        .toBe(200);
      const post = (data: object, source = origin) =>
        request.post(endpoint, { headers: { Origin: source }, data });
      expect(
        (await post({ action: "signup", email, password }, "https://other.invalid")).status(),
      ).toBe(403);
      expect((await post({ action: "save", token: "bad" })).status()).toBe(401);
      await page.goto(origin);
      const open = page.getByRole("button", { name: "My reports" });
      await page.getByRole("button", { name: "Sign up" }).click();
      const modal = page.getByRole("dialog");
      const button = (name: string) => modal.getByRole("button", { name, exact: true });
      await expect(modal.getByText("Create your account")).toBeVisible();
      await modal.getByLabel("Email address").fill("reader@example.invalid");
      await page.screenshot({ path: info.outputPath("sign-in.png") });
      const scan = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      expect(scan.violations.map((v) => v.id)).toEqual([]);
      const pass = modal.getByLabel("Password", { exact: true });
      await pass.fill(password);
      await modal.getByLabel("Confirm password").fill(`${password}1`);
      await button("Create account").click();
      await expect(modal.getByRole("alert")).toContainText("don’t match");
      await modal.getByLabel("Confirm password").fill(password);
      await button("Create account").click();
      await expect(modal.getByText("Signed in.", { exact: true })).toBeVisible();
      const session = (await page.context().cookies()).find((c) => c.name === "iw-session");
      expect(session?.httpOnly).toBe(true);
      expect(session?.sameSite).toBe("Strict");
      expect(session?.value.split(".")).toHaveLength(3);
      await modal.getByRole("link", { name: "Open calculator" }).click();
      await open.click();
      await button("My account").click();
      await button("Save report").click();
      await expect(modal.getByText("Saved to your account.")).toBeVisible();
      const stored = await page.evaluate(() =>
        JSON.stringify([localStorage, sessionStorage, document.cookie]),
      );
      expect(
        stored.includes(password) ||
          stored.includes("reader@example.invalid") ||
          stored.includes("iw-session") ||
          stored.includes("inferwise:library"),
      ).toBe(false);
      await page.reload();
      await open.click();
      await button("My account").click();
      await expect(modal.getByText("1 / 20")).toBeVisible();
      await button("Sign out").click();
      await expect(modal.getByText("Signed out.")).toBeVisible();
      const check = await request.get(endpoint, {
        headers: { Cookie: `iw-session=${session?.value}` },
      });
      expect(await check.json()).toEqual({ enabled: true, reports: null });
      await page.goto(origin);
      await page.getByRole("button", { name: "Log in" }).click();
      await modal.getByLabel("Email address").fill(email);
      await pass.fill(`${password}wrong`);
      await button("Log in").click();
      await expect(modal.getByRole("alert")).toContainText("didn’t match");
      await pass.fill(password);
      await button("Log in").click();
      await expect(modal.getByText("1 / 20")).toBeVisible();
      await button("Delete account").click();
      await button("Delete permanently").click();
      await expect(modal.getByText("Account deleted.")).toBeVisible();
      expect((await post({ action: "login", email, password })).status()).toBe(401);
    } finally {
      if (proc.exitCode === null) {
        const stopped = new Promise<void>((done) => proc.once("exit", () => done()));
        proc.kill();
        await stopped;
      }
    }
  } finally {
    await db.query(`DROP SCHEMA ${schema} CASCADE`);
    await db.end();
  }
});
