import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { encodeReport } from "../src/domain/share";

test("the full report still opens if the browser cannot generate a link", async ({ page }) => {
  await page.goto("/calculator");
  await page.evaluate(() => {
    Object.defineProperty(window.crypto, "getRandomValues", {
      value: () => {
        throw new Error("Random numbers unavailable");
      },
    });
  });
  await page.getByRole("button", { name: "View full report" }).click();
  await expect(page.getByRole("heading", { name: "Savings report" })).toBeVisible();
  await expect(page.getByText("$2,153.45", { exact: true })).toBeVisible();
  await expect(page.getByText("Sharing is unavailable for this report.")).toBeVisible();
  await page.getByRole("button", { name: "Edit workloads" }).click();
  await expect(page.getByLabel("Requests per month")).toHaveValue("40000");
});

test("a new visitor can open a shared report without inheriting the editor's draft", async ({
  page,
  browser,
  baseURL,
}, info) => {
  await page.goto("/calculator");
  await page.getByRole("button", { name: "View full report" }).click();
  await page.getByRole("button", { name: "Share report" }).click({ timeout: 4000 });
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Anyone with the link");
  const link = await dialog.getByLabel("Report link").inputValue();
  expect(link).toMatch(/^http:\/\/127\.0\.0\.1:3030\/r\/v1_[a-zA-Z0-9_-]+$/);
  await expect(dialog.getByRole("link", { name: "Open public report" })).toHaveAttribute(
    "href",
    link,
  );
  const preview = dialog.getByRole("img", { name: /savings/i });
  await expect.poll(() => preview.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1200);
  await page.screenshot({ path: info.outputPath("share.png") });
  await dialog.getByRole("button", { name: "Copy link" }).click();
  await expect(dialog.getByRole("status")).toHaveText(/Link copied|Copy the selected link/);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Edit workloads" }).click();
  await page.getByLabel("Requests per month").fill("5000");
  const context = await browser.newContext({ baseURL, viewport: page.viewportSize() });
  const visitor = await context.newPage();
  try {
    await visitor.goto(link);
    await expect(visitor.getByRole("heading", { name: "Savings report" })).toBeVisible();
    await expect(visitor.getByText("$2,153.45", { exact: true })).toBeVisible();
    await expect(visitor.getByText(/40,000 requests per month/)).toBeVisible();
    await expect(visitor.getByRole("button", { name: "Edit workloads" })).toHaveCount(0);
    await expect(visitor.getByRole("link", { name: "Try your own workload" })).toBeVisible();
    expect(
      await visitor.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(0);
    expect(
      (
        await new AxeBuilder({ page: visitor })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
          .analyze()
      ).violations.map((v) => v.id),
    ).toEqual([]);
  } finally {
    await context.close();
  }
});

test("unfurl bots receive absolute card URLs and a real 1200 by 630 image for zero savings", async ({
  request,
  baseURL,
}, info) => {
  const token = encodeReport(
    [
      {
        modelId: "ministral-3b-2512",
        requests: 1000,
        inputTokens: 1000,
        outputTokens: 1000,
        task: "chat",
        quality: "economy",
        prefixPercent: 0,
        batchPercent: 0,
      },
    ],
    { easyPercent: 0, hitPercent: 0, peakPercent: 0 },
  );
  const path = `/r/${token}`;
  const response = await request.get(path, {
    headers: { "user-agent": "Twitterbot/1.0", "x-forwarded-host": "not-our-host.invalid" },
  });
  expect(response.status()).toBe(200);
  const html = await response.text();
  const head = html.split("</head>")[0] ?? "";
  expect(head).toContain('content="summary_large_image"');
  expect(head).toContain('property="og:title" content="$0.00');
  expect(head).toContain(`property="og:url" content="${baseURL}${path}"`);
  expect(head).toContain(`property="og:image" content="${baseURL}${path}/preview"`);
  expect(head).toContain(`name="twitter:image" content="${baseURL}${path}/preview"`);
  expect(head).toContain('content="noindex, nofollow"');
  expect(head).not.toContain("not-our-host.invalid");
  const image = await request.get(`${path}/preview`);
  expect(image.headers()["content-type"]).toContain("image/png");
  const bytes = await image.body();
  expect(bytes.subarray(1, 4).toString()).toBe("PNG");
  expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([1200, 630]);
  await info.attach("zero-savings", { body: bytes, contentType: "image/png" });
});

test("invalid reports and previews both return 404", async ({ request }) => {
  for (const path of ["/r/v1_bad", "/r/v1_bad/preview"]) {
    const response = await request.get(path, { headers: { "user-agent": "Twitterbot/1.0" } });
    expect(response.status()).toBe(404);
  }
});

test("the demo is served as a seekable MP4", async ({ request }) => {
  const res = await request.get("/demo.mp4", { headers: { Range: "bytes=0-31" } });
  expect(res.status()).toBe(206);
  expect(res.headers()["content-type"]).toMatch(/^video\/mp4/);
  expect((await res.body()).toString("ascii", 4, 8)).toBe("ftyp");
});
