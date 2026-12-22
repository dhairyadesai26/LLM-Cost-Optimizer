import assert from "node:assert/strict";
import { catalog } from "../src/domain/catalog.ts";
import { estimate } from "../src/domain/estimate.ts";
import { encodeReport } from "../src/domain/share.ts";
import type { WorkloadLine } from "../src/domain/workload.ts";

const sample: WorkloadLine[] = [
  {
    modelId: "gpt-6.3-astra",
    requests: 40_000,
    inputTokens: 6000,
    outputTokens: 450,
    task: "chat",
    quality: "frontier",
    prefixPercent: 70,
    batchPercent: 20,
  },
];

async function check() {
  const site = URL.parse(process.argv[2] ?? "");
  assert(
    site && site.href === `${site.origin}/`,
    "Provide the site origin without a path or credentials.",
  );
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(site.hostname);
  assert(
    site.protocol === "https:" || (local && site.protocol === "http:"),
    "Use HTTPS or localhost.",
  );
  const { origin } = site;

  async function get(path: string, expected = 200) {
    const response = await fetch(origin + path, {
      redirect: "manual",
      signal: AbortSignal.timeout(20_000),
      // Preview bots need the metadata in the initial HTML head, even on errors.
      headers: path === "/" ? {} : { "user-agent": "Twitterbot/1.0" },
    });
    const { status } = response;
    if (status === 401 || status === 403 || (status >= 300 && status < 400)) {
      throw new Error(
        `HTTP ${status}. Check deployment protection and use the final public domain.`,
      );
    }
    assert(status === expected, `Expected HTTP ${expected} at ${path}, got ${status}.`);
    return response;
  }

  const home = await (await get("/")).text();
  assert(
    /<title>[^<]*InferWise/i.test(home) && home.includes("<main"),
    "Expected the InferWise home page.",
  );

  assert(home.includes('href="/calculator"'), "Missing calculator link.");
  const calculator = await (await get("/calculator")).text();
  assert(calculator.includes("Estimate your LLM savings"), "Expected the calculator.");
  const report = estimate(sample, catalog);
  const savings = report.monthlySavings.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
  });
  const path = `/r/${encodeReport(sample, report.scenario)}`;
  const html = await (await get(path)).text();
  const [head, body] = html.split("</head>");
  assert(body?.split("</main>")[0]?.includes(savings), `Missing ${savings} in the public report.`);
  const tags = head?.match(/<meta\s[^>]+>/gi) ?? [];
  function meta(key: string) {
    const tag = tags.find((item) => item.includes(`="${key}"`));
    const value = tag?.match(/\bcontent="([^"]*)"/i)?.[1];
    assert(value, `Missing ${key} in the crawler response.`);
    return value;
  }
  for (const key of ["og:title", "twitter:title"]) {
    assert(meta(key).includes(savings), `Missing ${savings} in ${key}.`);
  }
  assert(meta("robots").includes("noindex"), "The report needs a noindex tag.");
  assert(meta("og:url") === origin + path, "Check SITE_URL and the public report domain.");
  assert(meta("twitter:card") === "summary_large_image", "Expected a large X card.");
  const preview = `${path}/preview`;
  for (const key of ["og:image", "twitter:image"]) {
    assert(meta(key) === origin + preview, `Wrong ${key} URL. Check SITE_URL.`);
  }

  const image = await get(preview);
  const bytes = Buffer.from(await image.arrayBuffer());
  assert(image.headers.get("content-type")?.startsWith("image/png"), "Expected a PNG preview.");
  assert(
    bytes.length > 32 &&
      bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a" &&
      bytes.subarray(-8, -4).toString() === "IEND" &&
      bytes.readUInt32BE(16) === 1200 &&
      bytes.readUInt32BE(20) === 630,
    "Expected a complete 1200 by 630 PNG.",
  );

  for (const broken of ["/r/v1_bad", "/r/v1_bad/preview"]) {
    const response = await get(broken, 404);
    await response.body?.cancel();
  }
  console.log(
    `Passed on ${origin}. Home, ${savings} report, social preview and both 404s work signed out.`,
  );
}

check().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Deployment check failed.");
  process.exitCode = 1;
});
