import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

test("start without sample traffic, fill one workload and check the bill", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Clear example data" }).click({ timeout: 4000 });
  const requests = page.getByLabel("Requests per month");
  await expect(requests).toHaveValue("");
  await expect(page.getByRole("button", { name: "View full report" })).toBeDisabled();
  await requests.fill("10000");
  await page.getByLabel("Avg. input tokens").fill("1000");
  await page.reload();
  await expect(requests).toHaveValue("10000");
  await page.getByLabel("Avg. output tokens").fill("100");
  await page.getByRole("combobox", { name: "Current model" }).selectOption("gpt-6.2-sol");
  await page.getByRole("button", { name: "View full report" }).click();
  await expect(page.getByText("$30.00", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: /2\. Classification/ })).toHaveCount(0);
});

async function checkPage(page: Page, screen: string) {
  await page.screenshot({ path: test.info().outputPath(`${screen}.png`), fullPage: true });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth))
    .toBeLessThanOrEqual(0);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(results.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([]);
}

test("review two example workloads and return from the detailed report", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Estimate your LLM savings" })).toBeVisible();
  await expect(page.getByText("$2,153.45", { exact: true })).toBeVisible();
  await checkPage(page, "calculator");
  await page.getByRole("button", { name: "View full report" }).click();
  await expect(page.getByRole("heading", { name: "Savings report" })).toBeVisible();
  await expect(page.getByText("$25,841.40", { exact: true }).first()).toBeVisible();
  await checkPage(page, "report");
  await page.getByRole("button", { name: "Edit workloads" }).click();
  await expect(page.getByLabel("Requests per month")).toHaveValue("40000");
});

test("invalid drafts block reports and saved edits survive reload", async ({ page }) => {
  await page.goto("/");
  const requests = page.getByLabel("Requests per month");
  await requests.fill("");
  await expect(page.getByRole("button", { name: "View full report" })).toBeDisabled();
  await requests.fill("12500");
  const provider = page.getByRole("combobox", { name: "Provider", exact: true });
  await provider.selectOption("Mistral");
  await page.reload();
  await expect(requests).toHaveValue("12500");
  await expect(provider).toHaveValue("Mistral");
  await page.getByRole("button", { name: "Add workload" }).click();
  await expect(page.getByRole("button", { name: /Remove workload/ })).toHaveCount(3);
  await page.getByRole("button", { name: "Remove workload 3" }).click();
  await expect(page.getByRole("button", { name: /Remove workload/ })).toHaveCount(2);
});
