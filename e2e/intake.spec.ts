import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const row = {
  modelId: "gpt-6.2-sol",
  requests: 10_000,
  inputTokens: 1000,
  outputTokens: 100,
  task: "chat",
  quality: "balanced",
  prefixPercent: 0,
  batchPercent: 0,
  inferred: ["inputTokens", "quality"],
};
const description = "Ten thousand chats on GPT-6.2 Sol. Example reference orchid.";

test("the production route with AI switched off returns no private data", async ({ request }) => {
  const response = await request.post("/api/intake", { data: { description } });
  expect(response.status()).toBe(503);
  expect(response.headers()["cache-control"]).toContain("no-store");
  expect(await response.json()).toEqual({ error: "disabled" });
});

test("with AI off the offline sample opens an editable review without a POST", async ({
  page,
}, info) => {
  const methods: string[] = [];
  page.on("request", (req) => {
    if (new URL(req.url()).pathname === "/api/intake") methods.push(req.method());
  });
  await page.goto("/calculator");
  await page.getByLabel("Requests per month").fill("5555");
  expect(methods).toEqual([]);
  await page.getByText("Describe your workload", { exact: true }).click();
  await expect(page.getByText(/AI is switched off/)).toBeVisible();
  await expect(page.getByLabel("Workload description")).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("offline-sample.png"), fullPage: true });
  await page.getByRole("button", { name: "Review offline sample" }).click();
  await expect(page.getByRole("article")).toHaveCount(2);
  await expect(page.getByLabel("Requests per month").first()).toHaveValue("40000");
  await expect(page.getByLabel("Requests per month").last()).toHaveValue("200000");
  const tokens = page.getByLabel("Avg. input tokens").first();
  await expect(tokens).toHaveAccessibleDescription(/inferred/i);
  await tokens.fill("2000");
  await expect(tokens).not.toHaveAccessibleDescription(/inferred/i);
  await expect(page.getByRole("button", { name: "Calculate costs" })).toBeEnabled();
  await page.getByRole("button", { name: "Cancel review" }).click();
  await expect(page.getByLabel("Requests per month")).toHaveValue("5555");
  await page.getByText("Describe your workload", { exact: true }).click();
  await page.getByRole("button", { name: "Review offline sample" }).click();
  await page.getByRole("button", { name: "Calculate costs" }).click();
  await expect(page.getByText("$2,153.45", { exact: true })).toBeVisible();
  expect(methods).toEqual(["GET", "GET"]);
});

async function open(page: Page) {
  await page.route("**/api/intake", (route) =>
    route.request().method() === "GET"
      ? route.fulfill({ json: { enabled: true } })
      : route.fallback(),
  );
  await page.goto("/calculator");
  await page.getByText("Describe your workload", { exact: true }).click({ timeout: 5000 });
  const input = page.getByRole("textbox", { name: "Workload description" });
  await expect(input).toHaveAttribute("maxlength", "1500");
  const review = page.getByRole("button", { name: "Review suggestions" });
  await expect(review).toBeDisabled();
  await input.fill(description);
  await page.screenshot({ path: test.info().outputPath("description.png"), fullPage: true });
  return review;
}

test("review suggestions privately, edit an inferred count and confirm before pricing", async ({
  page,
}, info) => {
  let calls = 0;
  await page.route("**/api/intake", async (route) => {
    calls++;
    expect(route.request().postDataJSON()).toEqual({ description });
    await route.fulfill({ json: { lines: [row] } });
  });
  await (await open(page)).click();
  const title = page.getByRole("heading", { name: "Review your workloads" });
  await expect(title).toBeVisible();
  await expect(page.locator("main")).not.toContainText("$");
  await expect(page.getByText("Inferred", { exact: true })).toHaveCount(2);
  const input = page.getByRole("spinbutton", { name: "Avg. input tokens" });
  await expect(input).toHaveAccessibleDescription(/inferred/i);
  const output = page.getByRole("spinbutton", { name: "Avg. output tokens" });
  expect((await input.boundingBox())?.y).toBe((await output.boundingBox())?.y);
  await page.screenshot({ path: info.outputPath("review.png"), fullPage: true });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(0);
  const scan = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(scan.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([]);
  await input.fill("");
  const confirm = page.getByRole("button", { name: "Calculate costs" });
  await expect(confirm).toBeDisabled();
  await page.reload();
  await expect(title).toBeVisible();
  await expect(input).toHaveValue("");
  await expect(confirm).toBeDisabled();
  await input.fill("0");
  await page.reload();
  await expect(title).toBeVisible();
  await expect(input).toHaveValue("0");
  await expect(confirm).toBeDisabled();
  await input.fill("2000");
  await expect(input).not.toHaveAccessibleDescription(/inferred/i);
  await page.reload();
  await expect(title).toBeVisible();
  await expect(input).toHaveValue("2000");
  await expect(page.locator("main")).not.toContainText("$");
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain(
    "orchid",
  );
  await confirm.click();
  await expect(title).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "Monthly estimate" }).getByText("$50.00", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "View full report" }).click();
  await expect(page.getByRole("heading", { name: "Savings report" })).toBeVisible();
  await expect(page.locator("main")).not.toContainText("orchid");
  expect(calls).toBe(1);
});

test("cancelling a two-task review restores the original draft", async ({ page }) => {
  await page.route("**/api/intake", (route) =>
    route.fulfill({
      json: { lines: [row, { ...row, task: "extraction", inferred: ["modelId"] }] },
    }),
  );
  const review = await open(page);
  await page.getByLabel("Requests per month").fill("5555");
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await page.getByRole("button", { name: "Use example" }).click();
  await review.click();
  await expect(page.getByRole("article")).toHaveCount(2);
  await page.getByRole("button", { name: "Cancel review" }).click();
  await expect(page.getByLabel("Requests per month")).toHaveValue("5555");
  await page.reload();
  await expect(page.getByLabel("Requests per month")).toHaveValue("5555");
});

test("malformed suggestions, limits and provider errors leave manual entry available", async ({
  page,
}) => {
  const cases = [
    [200, { lines: [{ ...row, requests: -1 }] }, /verify/i],
    [503, { error: "disabled" }, /off/i],
    [429, { error: "rate_limit" }, /too many/i],
    [429, { error: "daily_limit" }, /budget/i],
    [504, { error: "timeout" }, /too long/i],
    [503, { error: "unavailable" }, /unavailable/i],
  ] as const;
  let index = 0;
  await page.route("**/api/intake", async (route) => {
    const entry = cases[index++];
    if (!entry) throw new Error("Unexpected extra request");
    await route.fulfill({ status: entry[0], json: entry[1] });
  });
  const review = await open(page);
  for (const [, , message] of cases) {
    await review.click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText(message);
    await expect(page.getByLabel("Requests per month")).toHaveValue("40000");
  }
  await page.getByRole("button", { name: "View full report" }).click();
  await expect(page.getByRole("heading", { name: "Savings report" })).toBeVisible();
});
