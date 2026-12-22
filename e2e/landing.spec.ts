import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("the homepage compares examples, plays the demo and opens the selected report", async ({
  page,
}, info) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("LLM inference.");
  await page.evaluate(() => document.fonts.ready);
  await expect(page.getByText("$2,153.45")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("landing.png") });
  const audit = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(audit.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([]);
  await page.getByRole("button", { name: "Watch demo" }).click();
  await expect(page.locator("video")).toHaveJSProperty("paused", false);
  await page.getByRole("button", { name: "Close video" }).click();
  await expect(page.locator("video")).toHaveCount(0);
  await page.getByText("How accurate is the estimate?").click();
  await expect(page.getByText(/It uses the published prices/)).toBeVisible();
  await page.getByLabel("Example workload").selectOption({ label: "Chat only" });
  const saving = await page
    .getByRole("region", { name: "Example estimate" })
    .locator("strong")
    .innerText();
  expect(saving).not.toBe("$2,153.45");
  await page.getByRole("button", { name: "View sample report" }).click();
  await expect(page).toHaveURL(/\/r\/v1_/);
  await expect(page.getByText(saving, { exact: true }).first()).toBeVisible();
});
test("visitors can open the calculator without signing in", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Estimate my savings" }).click();
  await expect(page.getByRole("heading", { name: "Estimate your LLM savings" })).toBeVisible();
});
