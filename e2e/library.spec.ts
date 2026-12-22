import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("a device save survives reload, stays separate from edits and can be removed", async ({
  page,
}, info) => {
  await page.goto("/calculator");
  const open = page.getByRole("button", { name: "My reports" });
  await open.click();
  const modal = page.getByRole("dialog");
  const save = modal.getByRole("button", { name: "Save report", exact: true });
  await save.click();
  await expect(modal.getByRole("button", { name: "Saved", exact: true })).toBeDisabled();
  await expect(modal.getByText("1 / 20")).toBeVisible();
  await page.screenshot({ path: info.outputPath("library.png") });
  const scan = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(scan.violations.map((v) => v.id)).toEqual([]);
  expect(await modal.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  await page.reload();
  await page.getByLabel("Requests per month").fill("5000");
  await open.click();
  await modal.getByRole("button", { name: /GPT-6.3 Astra/ }).click();
  await expect(modal.getByText("$2,153.45", { exact: true })).toBeVisible();
  expect(await modal.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  await modal.getByRole("button", { name: "Back" }).click();
  await modal.getByRole("button", { name: "Remove saved report 1" }).click();
  await modal.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(modal.getByText("0 / 20")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Requests per month")).toHaveValue("5000");
});

test("disabled sign-in requests no email and keeps device saves available", async ({ page }) => {
  await page.goto("/calculator");
  await page.getByRole("button", { name: "My reports" }).click();
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText(/Sign-in is unavailable/)).toBeVisible();
  await expect(page.locator('input[type="email"]')).toHaveCount(0);
  await page.getByRole("button", { name: "This device" }).click();
  await expect(page.getByRole("button", { name: "Save report", exact: true })).toBeEnabled();
});
