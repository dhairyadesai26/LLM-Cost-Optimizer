import { z } from "zod";
import {
  type Quality,
  qualities,
  type Task,
  type WorkloadLine,
  workloadSchema,
} from "./workload.ts";

export interface Model {
  id: string;
  name: string;
  provider: string;
  input: number;
  output: number;
  cache?: { read: number; write: number; minPrefix: number; block?: number };
  batch?: "stack" | "separate";
  offPeak?: boolean;
  small?: boolean;
  tiers: Record<Task, Quality | null>;
  tradeoff: string;
}

const percent = z.number().min(0).max(100);
export const settings = z.strictObject({
  hitPercent: percent.default(80),
  easyPercent: percent.max(50).default(20),
  peakPercent: percent.default(100),
});
type Settings = z.infer<typeof settings>;
const million = 1_000_000;
function cents(value: number) {
  const scaled = value * 100;
  // A binary float can sit just below an exact half-cent after multiplication.
  return Math.round(scaled + 4 * Number.EPSILON * Math.abs(scaled));
}
const money = (value: number) => cents(value) / 100;

// Quote a single task or the whole plan at full precision. Adding rounded
// discounts for small tasks can give a different answer from one contract.
function commitment(optimized: number) {
  const extra = cents(optimized * 0.2);
  return { cost: (cents(optimized) - extra) / 100, extraSavings: extra / 100 };
}

function price(line: WorkloadLine, model: Model, requests: number, options: Settings) {
  // Rates are USD per million tokens. DeepSeek off-peak traffic pays half.
  const factor = model.offPeak ? 0.5 + options.peakPercent / 200 : 1;
  const unit =
    (factor * (line.inputTokens * model.input + line.outputTokens * model.output)) / million;
  const list = unit * requests;
  const delayed = model.batch ? Math.floor((requests * line.batchPercent) / 100) : 0;

  function cacheCredit(count: number) {
    const cache = model.cache;
    if (!cache || count < 2) return 0;
    const block = cache.block ?? 1;
    const prefix = Math.floor((line.inputTokens * line.prefixPercent) / (100 * block)) * block;
    if (prefix < cache.minPrefix) return 0;
    // Effective monthly hit share includes misses. At least one write per pool.
    const reads = Math.min(count - 1, Math.floor((count * options.hitPercent) / 100));
    const prefixCost = reads * cache.read + (count - reads) * cache.write;
    return (factor * prefix * Math.max(0, count * model.input - prefixCost)) / million;
  }

  const allCached = cacheCredit(requests);
  const liveCredit = cacheCredit(requests - delayed);
  const delayedCredit = model.batch === "stack" ? cacheCredit(delayed) : 0;
  const batchCredit = (unit * delayed - delayedCredit) / 2;
  const useBatch = liveCredit + delayedCredit + batchCredit > allCached;
  const caching = useBatch ? liveCredit + delayedCredit : allCached;
  const batch = useBatch ? batchCredit : 0;
  return { modelId: model.id, list, caching, batch, cost: list - caching - batch };
}

function estimateLine(line: WorkloadLine, catalog: readonly Model[], options: Settings) {
  const current = catalog.find((model) => model.id === line.modelId);
  if (!current) throw new Error("Unknown modelId");
  const base = price(line, current, line.requests, options);
  const qualifies = (model: Model) => {
    const tier = model.tiers[line.task];
    return tier !== null && qualities.indexOf(tier) >= qualities.indexOf(line.quality);
  };

  const ranked = catalog
    .filter(qualifies)
    .map((model) => ({
      ...price(line, model, line.requests, options),
      tier: model.tiers[line.task],
      tradeoff: model.tradeoff,
    }))
    .sort(
      (a, b) =>
        a.cost - b.cost || Number(b.modelId === current.id) - Number(a.modelId === current.id),
    );

  // A switch and a split are competing plans. Never take credit for both.
  const best = ranked[0];
  let plan = best && best.cost <= base.cost ? best : base;
  const qualityGap = !qualifies(current) && plan === base;
  let route: { modelId: string; requests: number } | null = null;
  let splitOption: { modelId: string; requests: number; cost: number } | null = null;
  let splitCost = base.cost;
  const easy = Math.floor((line.requests * options.easyPercent) / 100);
  if (easy > 0 && line.quality !== "frontier" && qualifies(current)) {
    const retained = price(line, current, line.requests - easy, options);
    for (const model of catalog) {
      if (!model.small || model.id === current.id || !model.tiers[line.task]) continue;
      const routed = price(line, model, easy, options);
      const cost = retained.cost + routed.cost;
      if (cents(cost) >= cents(base.cost) || cost >= splitCost) continue;
      splitCost = cost;
      splitOption = { modelId: model.id, requests: easy, cost: money(cost) };
      if (cost >= plan.cost) continue;
      plan = {
        modelId: current.id,
        list: retained.list + routed.list,
        caching: retained.caching + routed.caching,
        batch: retained.batch + routed.batch,
        cost,
      };
      route = { modelId: model.id, requests: easy };
    }
  }

  return {
    current: base.list,
    optimized: plan.cost,
    modelId: plan.modelId,
    qualityGap,
    route,
    splitOption,
    savings: {
      switchModel: route ? 0 : base.list - plan.list,
      routing: route ? base.list - plan.list : 0,
      caching: plan.caching,
      batch: plan.batch,
    },
    options: ranked.slice(0, 3).map(({ modelId, list, cost, tier, tradeoff }) => ({
      modelId,
      list: money(list),
      cost: money(cost),
      tier,
      tradeoff,
    })),
  };
}

type Savings = ReturnType<typeof estimateLine>["savings"];

// Round successive balances, so the bars always add up to the displayed saving.
function breakdown(current: number, optimized: number, savings: Savings) {
  const start = cents(current);
  const end = cents(optimized);
  // Work back from the actual bill. Repeating the subtractions can lose a cent.
  const beforeBatch = cents(optimized + savings.batch);
  const beforeCache = cents(optimized + savings.batch + savings.caching);
  const afterSwitch = savings.routing === 0 ? beforeCache : cents(current - savings.switchModel);
  return {
    switchModel: (start - afterSwitch) / 100,
    routing: (afterSwitch - beforeCache) / 100,
    caching: (beforeCache - beforeBatch) / 100,
    batch: (beforeBatch - end) / 100,
  };
}

export function estimate(
  lines: WorkloadLine[],
  catalog: readonly Model[],
  options: z.input<typeof settings> = {},
) {
  const scenario = settings.parse(options);
  const valid = workloadSchema(catalog.map((model) => model.id)).parse(lines);
  const results = valid.map((line) => estimateLine(line, catalog, scenario));
  const total = (pick: (line: (typeof results)[number]) => number) =>
    results.reduce((sum, result) => sum + pick(result), 0);
  const current = total((row) => row.current);
  const optimized = total((row) => row.optimized);
  const monthlySavings = (cents(current) - cents(optimized)) / 100;
  const followUp: "price-alert" | "call" | "save" =
    monthlySavings < 50 ? "price-alert" : monthlySavings > 1000 ? "call" : "save";
  return {
    scenario,
    current: money(current),
    optimized: money(optimized),
    monthlySavings,
    annualSavings: money(monthlySavings * 12),
    commitment: commitment(optimized),
    followUp,
    savings: breakdown(current, optimized, {
      switchModel: total((row) => row.savings.switchModel),
      routing: total((row) => row.savings.routing),
      caching: total((row) => row.savings.caching),
      batch: total((row) => row.savings.batch),
    }),
    lines: results.map((row) => ({
      ...row,
      current: money(row.current),
      optimized: money(row.optimized),
      commitment: commitment(row.optimized),
      savings: breakdown(row.current, row.optimized, row.savings),
    })),
  };
}

export type Report = ReturnType<typeof estimate>;
