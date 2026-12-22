import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const email = "reader@example.invalid";

test("email disabled returns a private error without saving a lead", async ({ request }) => {
  const res = await request.post("/api/leads", { data: { email } });
  expect(res.status()).toBe(503);
  expect(res.headers()["cache-control"]).toContain("no-store");
  expect(await res.json()).toEqual({ error: "disabled" });
});

test("with email off a call request offers only the public link and collects no details", async ({
  page,
}, info) => {
  const methods: string[] = [];
  page.on("request", (req) => {
    if (new URL(req.url()).pathname === "/api/leads") methods.push(req.method());
  });
  await page.goto("/calculator");
  await page.getByRole("button", { name: "View full report" }).click();
  const call = page.getByRole("button", { name: "Request a call", exact: true });
  await expect(call).toBeVisible();
  expect(methods).toEqual([]);
  await call.click();
  const modal = page.getByRole("dialog");
  await expect(modal).toContainText(/Email is switched off/);
  await expect(modal).toContainText(/Anyone with the link/);
  await expect(modal.locator("form, input:not([readonly]), select")).toHaveCount(0);
  const link = modal.getByLabel("Copy report link");
  await expect(link).toHaveAttribute("readonly", "");
  await expect(link).toHaveValue(/^http:\/\/127\.0\.0\.1:3030\/r\/v1_[a-zA-Z0-9_-]+$/);
  expect(await modal.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
  await page.screenshot({ path: info.outputPath("email-off.png") });
  const saved = await link.inputValue();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Share report" }).click();
  await expect(page.getByLabel("Report link", { exact: true })).toHaveValue(saved);
  expect(methods).toEqual(["GET"]);
});

async function openReport(page: Page, action = "Email report") {
  await page.route("**/api/leads", (route) =>
    route.request().method() === "GET"
      ? route.fulfill({ json: { enabled: true } })
      : route.fallback(),
  );
  await page.getByRole("button", { name: "View full report" }).click();
  await page.getByRole("button", { name: action, exact: true }).click({ timeout: 4000 });
  return page.getByRole("dialog", { name: "Email your report" });
}

test("the report can be emailed without sharing contact details or requesting a call", async ({
  page,
}) => {
  let body: unknown;
  await page.route("**/api/leads", async (route) => {
    expect(route.request().method()).toBe("POST");
    body = route.request().postDataJSON();
    await route.fulfill({ json: { status: "accepted" } });
  });
  await page.goto("/calculator");
  await expect(page.locator('input[type="email"]')).toHaveCount(0);
  const modal = await openReport(page);
  await expect(modal.getByRole("checkbox", { name: /call/i })).not.toBeChecked();
  await modal.getByLabel("Email address").fill(email);
  await modal.getByRole("button", { name: "Send report" }).click();
  await expect(modal.getByRole("status")).toContainText(/queued/i);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Share report" }).click();
  const link = await page.getByLabel("Report link").inputValue();
  expect(body).toEqual({
    token: new URL(link).pathname.split("/").pop(),
    email,
    interest: "report",
  });
  expect(link).not.toContain(email);
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain(
    email,
  );
  await page.goto(link);
  await expect(page.locator('input[type="email"]')).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Email report" })).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText(email);
});

test("large savings offer an optional call and work details in an accessible dialog", async ({
  page,
}, info) => {
  let body: unknown;
  await page.route("**/api/leads", async (route) => {
    body = route.request().postDataJSON();
    await route.fulfill({ json: { status: "accepted" } });
  });
  await page.goto("/calculator");
  const modal = await openReport(page, "Request a call");
  const consent = modal.getByRole("checkbox", { name: /call/i });
  await expect(consent).toBeChecked();
  await consent.uncheck();
  await expect(modal.getByRole("button", { name: "Send report", exact: true })).toBeVisible();
  await consent.check();
  await modal.getByText("Work details (optional)").click();
  const emailField = modal.getByLabel("Email address");
  await expect(emailField).toHaveAttribute("maxlength", "254");
  await expect(modal.getByLabel("Company name")).toHaveAttribute("maxlength", "100");
  await expect(modal.getByLabel("Role", { exact: true })).toHaveAttribute("maxlength", "80");
  await page.screenshot({ path: info.outputPath("lead.png") });
  expect(await modal.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
  const scan = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(scan.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([]);
  await emailField.fill("invalid");
  const send = modal.getByRole("button", { name: /send report and request a call/i });
  await send.click();
  await expect(emailField).toBeFocused();
  expect(body).toBeUndefined();
  await emailField.fill(email);
  await modal.getByLabel("Company name").fill("  Sample Studio  ");
  await modal.getByLabel("Role", { exact: true }).fill("Engineer");
  await modal.getByLabel("Monthly LLM spend").selectOption("Under $100");
  await send.click();
  await expect(modal.getByRole("status")).toContainText(/call/i);
  expect(body).toEqual({
    token: expect.stringMatching(/^v1_/),
    email,
    company: "Sample Studio",
    role: "Engineer",
    spendBand: "Under $100",
    interest: "call",
  });
  expect(
    await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, location.href])),
  ).not.toMatch(/Sample Studio|reader@|Engineer/);
});

test("small savings offer a price alert and no sales call", async ({ page }) => {
  let body: unknown;
  await page.route("**/api/leads", async (route) => {
    body = route.request().postDataJSON();
    await route.fulfill({ json: { status: "accepted" } });
  });
  await page.goto("/calculator");
  await page.getByRole("button", { name: "Remove workload 1" }).click();
  await page.getByLabel("Requests per month").fill("1000");
  const modal = await openReport(page);
  await expect(page.getByRole("button", { name: "Request a call" })).toHaveCount(0);
  const optIn = modal.getByRole("checkbox", { name: /prices drop/i });
  await expect(optIn).not.toBeChecked();
  await optIn.check();
  await modal.getByLabel("Email address").fill(email);
  await modal.getByRole("button", { name: /send report and sign up/i }).click();
  await expect(modal.getByRole("status")).toContainText(/price/i);
  expect(body).toEqual({ token: expect.stringMatching(/^v1_/), email, interest: "price-alert" });
});

test("mid-range savings allow only a report, with a copyable link after any email failure", async ({
  page,
}) => {
  const failures = [
    [503, "disabled", /off/i],
    [429, "rate_limit", /10 minutes/i],
    [413, "too_large", /long/i],
    [400, "invalid_input", /check/i],
    [503, "unavailable", /unavailable/i],
    [200, "unexpected", /confirm/i],
    [502, "mail_unconfirmed", /saved/i],
  ] as const;
  let index = 0;
  await page.route("**/api/leads", async (route) => {
    const entry = failures[index++];
    if (!entry) throw new Error("Unexpected retry");
    await route.fulfill({ status: entry[0], json: { error: entry[1] } });
  });
  await page.goto("/calculator");
  await page.getByRole("button", { name: "Remove workload 1" }).click();
  const modal = await openReport(page);
  await expect(modal.getByRole("checkbox")).toHaveCount(0);
  await modal.getByLabel("Email address").fill(email);
  for (const [, , message] of failures) {
    await modal.getByRole("button", { name: "Send report" }).click();
    await expect(modal.getByRole("alert")).toContainText(message);
    await expect(modal.getByLabel("Copy report link")).toHaveValue(
      /^http:\/\/127\.0\.0\.1:3030\/r\/v1_[a-zA-Z0-9_-]+$/,
    );
  }
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Edit workloads" }).click();
  await expect(page.getByLabel("Requests per month")).toHaveValue("200000");
});
