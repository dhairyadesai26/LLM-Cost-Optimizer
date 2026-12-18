import { ArrowRight, Info, TrendingDown } from "lucide-react";
import type { Report } from "../domain/estimate";

const price = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
export const usd = (value: number) => price.format(value);

function Flow({ fraction }: { fraction: number }) {
  // Each strand starts in the old bill. The height on the right scales with the remaining cost.
  const strands = Array.from({ length: 33 }, (_, i) => i);
  return (
    <svg className="flow" viewBox="0 0 360 96" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="stream" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="360" y2="0">
          <stop stopColor="#65b3ff" />
          <stop offset="0.54" stopColor="#57d4db" />
          <stop offset="1" stopColor="#7df1bc" />
        </linearGradient>
      </defs>
      {strands.map((i) => {
        const top = 91 - 2.69 * i;
        const end = 91 - 2.69 * i * fraction;
        return (
          <path
            key={i}
            d={`M3 ${top} C170 ${top} 175 ${end} 357 ${end}`}
            fill="none"
            stroke="url(#stream)"
            strokeWidth={i === 32 ? 2 : 1.05}
            opacity={i === 32 ? 1 : 0.23 + i * 0.012}
          />
        );
      })}
      <path d="M3 5V91" stroke="#95cdfb" strokeWidth="5" strokeLinecap="round" />
      <path
        d={`M357 ${91 - 86 * fraction} V91`}
        stroke="#8af6cf"
        strokeWidth="5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function EstimatePanel({
  report,
  openReport,
}: {
  report: Report | null;
  openReport: () => void;
}) {
  const fraction = report?.current ? report.optimized / report.current : 1;
  const saving = report ? usd(report.monthlySavings) : "—";
  return (
    <section className="preview" aria-label="Monthly estimate">
      <div aria-live="polite" aria-atomic="true">
        <div className="preview-label">
          Estimated monthly savings
          {report && report.monthlySavings > 0 && (
            <span>
              <TrendingDown size={15} aria-hidden="true" />
              {Math.min(100, Math.round(100 * (1 - fraction) * 10) / 10)}%
            </span>
          )}
        </div>
        <div className="saving" style={{ fontSize: `min(3.4rem, ${152 / saving.length}cqi)` }}>
          {saving}
        </div>
        <p>
          {report ? (
            <>
              <strong>{usd(report.annualSavings)}</strong> per year
            </>
          ) : (
            "Check your workload values to continue."
          )}
        </p>
      </div>
      <div className="compare">
        <div>
          Current cost<b>{report ? usd(report.current) : "—"}</b>
        </div>
        <div>
          Optimized cost<b>{report ? usd(report.optimized) : "—"}</b>
        </div>
      </div>
      <Flow fraction={fraction} />
      {report && (
        <div className="quick-bars">
          {(
            [
              ["Model switch", "switchModel"],
              ["Prompt caching", "caching"],
              ["Batch pricing", "batch"],
              ["Routing", "routing"],
            ] as const
          ).map(([name, key]) => (
            <div key={key}>
              <span>{name}</span>
              <b>{usd(report.savings[key])}</b>
            </div>
          ))}
        </div>
      )}
      <button className="primary" type="button" disabled={!report} onClick={openReport}>
        View full report <ArrowRight size={19} aria-hidden="true" />
      </button>
      <p className="fine">
        <Info aria-hidden="true" size={15} />{" "}
        {report?.followUp === "price-alert"
          ? "Little room to save on this setup."
          : "Based on list prices before any contract."}
      </p>
    </section>
  );
}
