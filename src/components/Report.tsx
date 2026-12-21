import { ArrowLeft, ChevronDown, TrendingDown } from "lucide-react";
import type { ReactNode } from "react";
import { catalog, checkedOn } from "../domain/catalog";
import type { Report } from "../domain/estimate";
import type { Task, WorkloadLine } from "../domain/workload";
import styles from "./report.module.css";

type Result = Report["lines"][number];
const prices = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const dollars = (value: number) => prices.format(value === 0 ? 0 : value);
const count = (value: number) => value.toLocaleString("en-US");
const models = new Map(catalog.map(({ id, name, provider }) => [id, `${name} on ${provider}`]));
const model = (id: string) => models.get(id) ?? id;
const tasks: Record<Task, string> = {
  chat: "Chat assistant",
  extraction: "Classification / extraction",
  summary: "Summarization",
  code: "Code generation",
  rag: "RAG / Q&A",
  agent: "Agent / multi-step",
};
const leverNames = {
  switchModel: "Model switch",
  routing: "Routing",
  caching: "Prompt caching",
  batch: "Batch pricing",
};

function Totals({ report }: { report: Report }) {
  const figures = [
    ["Current monthly spend", dollars(report.current)],
    ["Optimized monthly spend", dollars(report.optimized)],
    ["Monthly savings", dollars(report.monthlySavings)],
    ["Annual savings", dollars(report.annualSavings)],
  ] as const;
  return (
    <dl className={styles.totals} data-long={figures.some(([, text]) => text.length > 12)}>
      {figures.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd style={{ fontSize: `min(2.1rem, ${148 / value.length}cqi)` }}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function SavingsChart({ savings }: { savings: Report["savings"] }) {
  // Place every bar on the same dollar scale. A pricier model can win after cache hits.
  const values = Object.values(savings);
  const min = Math.min(0, ...values);
  const range = Math.max(0, ...values) - min || 1;
  return (
    <section className={styles.chart}>
      <h2>Monthly savings by change</h2>
      <dl>
        {Object.entries(savings).map(([key, value]) => (
          <div key={key} data-negative={value < 0}>
            <dt>{leverNames[key as keyof typeof leverNames]}</dt>
            <dd>
              <span className={styles.track} aria-hidden="true">
                <span
                  style={{
                    left: `${(100 * (Math.min(0, value) - min)) / range}%`,
                    width: `${(100 * Math.abs(value)) / range}%`,
                  }}
                />
                {min < 0 && <i style={{ left: `${(-100 * min) / range}%` }} />}
              </span>
              <span>{dollars(value)}</span>
            </dd>
          </div>
        ))}
      </dl>
      {min < 0 && (
        <p>
          A negative bar means a higher list price. Discounts on that model more than cover the
          difference.
        </p>
      )}
    </section>
  );
}

function Commitment({ report, contact }: { report: Report; contact?: ReactNode }) {
  const { commitment, monthlySavings, followUp } = report;
  const tiny = followUp === "price-alert";
  return (
    <aside className={styles.offer} data-highlight={followUp === "call"}>
      <h2>
        {tiny
          ? monthlySavings === 0
            ? "No cheaper plan found"
            : "A small saving"
          : "Optional Meterline discount"}
      </h2>
      {tiny && (
        <p>
          {monthlySavings === 0
            ? "The options we checked offer no monthly savings at this usage."
            : "You could save less than $50 a month. A switch may cost more in engineering time."}
        </p>
      )}
      <p>Estimated bill with the optional 20% Meterline discount</p>
      <strong>
        {dollars(commitment.cost)} <small>per month</small>
      </strong>
      <p>
        Committing to capacity would save another {dollars(commitment.extraSavings)} a month. The
        totals above exclude this offer.
      </p>
      {contact}
    </aside>
  );
}

function advice(line: WorkloadLine, row: Result) {
  if (row.qualityGap)
    return "Every model that meets your quality target costs more, so the estimate keeps your current model and flags the gap.";
  if (row.route)
    return `Send ${count(row.route.requests)} easy requests to ${model(row.route.modelId)} and keep the rest on the current model for harder work.`;
  if (row.modelId !== line.modelId) {
    if (row.savings.switchModel < 0)
      return "The higher list price pays off because this model saves more after discounts.";
    return "This model meets the selected quality tier at the lowest estimated monthly cost.";
  }
  if (row.savings.caching && row.savings.batch)
    return "Keep the model, cache the shared prompt and batch requests that can wait.";
  if (row.savings.caching)
    return "Keep the model and reuse the shared prompt to pay less for repeated input.";
  if (row.savings.batch)
    return "Keep the model and send requests that can wait through the batch API.";
  return "Keep this model because none of the qualifying options lowers this bill.";
}

function Comparison({ row, first }: { row: Result; first: boolean }) {
  return (
    <details className={styles.comparison} open={first}>
      <summary>
        Compare {row.options.length} models <ChevronDown size={17} aria-hidden="true" />
      </summary>
      <p>Each option runs the full workload. Prices include eligible cache and batch discounts.</p>
      <ol>
        {row.options.map((option) => (
          <li key={option.modelId}>
            <div>
              <strong>{model(option.modelId)}</strong>
              <span className={styles.tier}>{option.tier} tier</span>
            </div>
            <b>{dollars(option.cost)} / mo</b>
            <span>{option.tradeoff}</span>
          </li>
        ))}
      </ol>
      {row.splitOption && !row.route && (
        <p>
          Routing {count(row.splitOption.requests)} easy requests to{" "}
          {model(row.splitOption.modelId)} and keeping the rest on your current model would cost{" "}
          {dollars(row.splitOption.cost)} a month. This alternative is outside the total.
        </p>
      )}
    </details>
  );
}

function Workload({ line, row, index }: { line: WorkloadLine; row: Result; index: number }) {
  return (
    <article className={styles.workload}>
      <div className={styles.heading}>
        <h3>
          {index + 1}. {tasks[line.task]}
        </h3>
        <strong className={styles.saved}>
          {dollars(row.current - row.optimized)} saved per month
        </strong>
      </div>
      <p>
        {count(line.requests)} {line.requests === 1 ? "request" : "requests"} per month ·{" "}
        {count(line.inputTokens)} input and {count(line.outputTokens)} output tokens per request ·{" "}
        {line.quality} quality
      </p>
      <dl className={styles.plan}>
        <div>
          <dt>Current · {model(line.modelId)}</dt>
          <dd>{dollars(row.current)}</dd>
        </div>
        <div>
          <dt>
            {row.qualityGap ? "Below target" : row.route ? "Split traffic" : "Recommended"} ·{" "}
            {row.route
              ? `${model(line.modelId)} + ${model(row.route.modelId)}`
              : model(row.modelId)}
          </dt>
          <dd>{dollars(row.optimized)}</dd>
        </div>
      </dl>
      <p className={styles.advice} data-gap={row.qualityGap}>
        {advice(line, row)}
      </p>
      {(row.savings.caching > 0 || row.savings.batch > 0) && (
        <p>
          {Object.entries(row.savings)
            .filter(([, value]) => value !== 0)
            .map(
              ([key, value]) => `${leverNames[key as keyof typeof leverNames]} ${dollars(value)}`,
            )
            .join(" · ")}
        </p>
      )}
      <p>
        {line.prefixPercent}% repeated input · {line.batchPercent}% can wait up to 24 hours
      </p>
      {row.commitment.extraSavings > 0 && (
        <p>
          With Meterline’s optional 20% discount, this task would cost{" "}
          <strong>{dollars(row.commitment.cost)}</strong> per month, saving another{" "}
          {dollars(row.commitment.extraSavings)}.
        </p>
      )}
      <Comparison row={row} first={index === 0} />
    </article>
  );
}

type ReportProps = {
  lines: WorkloadLine[];
  report: Report;
  onEdit?: () => void;
  share?: ReactNode;
  contact?: ReactNode;
};

export function ReportView({ lines, report, onEdit, share, contact }: ReportProps) {
  const { scenario } = report;
  return (
    <div className={styles.report}>
      <div className={styles.heading}>
        <h1>Savings report</h1>
        {onEdit && (
          <div className={styles.actions}>
            <button type="button" className={styles.edit} onClick={onEdit}>
              <ArrowLeft size={17} aria-hidden="true" /> Edit workloads
            </button>
            {share}
          </div>
        )}
      </div>
      <p>
        USD estimates for {lines.length} {lines.length === 1 ? "workload" : "workloads"}. Annual
        savings assume the same usage for 12 months.
      </p>
      <Totals report={report} />
      <div className={styles.breakdown}>
        <SavingsChart savings={report.savings} />
        <Commitment report={report} contact={contact} />
      </div>
      <h2 className={styles.sectionTitle}>
        <TrendingDown size={23} aria-hidden="true" /> Workload breakdown
      </h2>
      {report.lines.map((row, index) => {
        const line = lines[index];
        return (
          line && (
            <Workload
              // biome-ignore lint/suspicious/noArrayIndexKey: A fixed report can contain identical workload lines in their original order.
              key={index}
              line={line}
              row={row}
              index={index}
            />
          )
        );
      })}
      <section className={styles.notes}>
        <h2>How to read this estimate</h2>
        <p>
          We start with list prices, then compare a full switch with a traffic split. Only the
          cheaper plan counts. Cache savings apply to the selected models first. Batch pricing
          applies next to eligible requests, so the same saving never counts twice.
        </p>
        <p>
          {scenario.easyPercent
            ? `We model a split for the easiest ${scenario.easyPercent}% of requests to limit risk on harder tasks.`
            : "The estimate excludes traffic splits."}{" "}
          Frontier requests never split. We assume up to {scenario.hitPercent}% of eligible calls
          reuse the prefix and {scenario.peakPercent}% of direct DeepSeek traffic runs at peak
          rates.
        </p>
        <p>
          Quality tiers are a guide. Check real answers before switching. Prices were checked on{" "}
          {checkedOn}. We round each task and the combined bill separately, so adding the displayed
          amounts can differ from the total by a cent or two.
        </p>
      </section>
    </div>
  );
}
