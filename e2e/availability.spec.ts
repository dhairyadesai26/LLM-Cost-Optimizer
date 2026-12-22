import { expect, test } from "@playwright/test";

test("checking service availability reveals only one flag and cannot be cached", async ({
  request,
}) => {
  for (const service of ["intake", "leads", "account"]) {
    const result = await request.get(`/api/${service}`);
    expect(result.status()).toBe(200);
    expect(result.headers()["cache-control"]).toContain("no-store");
    expect(result.headers()["referrer-policy"]).toBe("no-referrer");
    expect(result.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(await result.json()).toEqual({ enabled: false });
  }
});

test("a failed or malformed check keeps personal fields hidden and can be retried", async ({
  page,
}) => {
  let tries = 0;
  await page.route("**/api/intake", (route) => {
    tries++;
    return tries === 1 ? route.abort() : route.fulfill({ json: { enabled: true } });
  });
  await page.route("**/api/leads", (route) => route.fulfill({ json: { enabled: "false" } }));
  await page.goto("/calculator");
  const toggle = page.getByText("Describe your workload", { exact: true });
  await toggle.click();
  await expect(page.getByText(/couldn’t check AI/)).toBeVisible();
  await expect(page.getByLabel("Workload description")).toHaveCount(0);
  await toggle.click();
  await expect(page.getByRole("button", { name: "Review offline sample" })).toHaveCount(0);
  await toggle.click();
  await expect(page.getByLabel("Workload description")).toBeVisible();
  await page.getByRole("button", { name: "View full report" }).click();
  await page.getByRole("button", { name: "Email report", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(/couldn’t check email/);
  await expect(dialog.getByLabel("Copy report link")).toBeVisible();
  await expect(dialog.getByLabel("Email address")).toHaveCount(0);
});
