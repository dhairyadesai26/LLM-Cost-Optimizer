import type { Report } from "../domain/estimate";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const mint = "#92f4d2";
const muted = "#bed9e9";

// The image renderer has no browser layout engine. Leave space for the longest bills.
function fit(value: string, width: number, maximum: number) {
  return Math.min(maximum, Math.floor(width / (0.56 * value.length)));
}

function Ribbon({ remaining }: { remaining: number }) {
  // The ribbon height at each end represents the monthly cost on that side.
  const end = 216 - 200 * remaining;
  return (
    <svg width="438" height="232" viewBox="0 0 438 232" aria-hidden="true">
      <defs>
        <linearGradient id="ribbon" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="438" y2="0">
          <stop stopColor="#65b3ff" />
          <stop offset="1" stopColor={mint} />
        </linearGradient>
      </defs>
      {Array.from({ length: 41 }, (_, i) => {
        const left = 216 - 5 * i;
        const right = 216 - 5 * i * remaining;
        return (
          <path
            key={left}
            d={`M5 ${left} C210 ${left} 215 ${right} 433 ${right}`}
            fill="none"
            stroke="url(#ribbon)"
            strokeWidth={i === 40 ? 4 : 2}
            opacity={0.3 + i / 80}
          />
        );
      })}
      <path d="M5 16V216" stroke="#95cdfb" strokeWidth="9" strokeLinecap="round" />
      <path d={`M433 ${end}V216`} stroke={mint} strokeWidth="9" strokeLinecap="round" />
    </svg>
  );
}

export function ReportCard({ report, count }: { report: Report; count: number }) {
  const monthly = usd.format(report.monthlySavings);
  const annual = `${usd.format(report.annualSavings)} per year`;
  const current = usd.format(report.current);
  const optimized = usd.format(report.optimized);
  const priceSize = fit(current, 208, 32);
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: "100%",
        height: "100%",
        padding: "54px 66px",
        color: "white",
        backgroundColor: "#0c283e",
        backgroundImage: "radial-gradient(ellipse at 100% 0%, #144854, #0c283e 70%)",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          borderBottom: "1px solid #426174",
          paddingBottom: 36,
        }}
      >
        <svg width="58" height="58" viewBox="0 0 40 40" fill="none" aria-hidden="true">
          <rect width="40" height="40" rx="12" fill="#087865" />
          <path
            d="M9 12v13a5 5 0 0 0 10 0V14M19 24a5 5 0 0 0 10 0V12"
            stroke="white"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <circle cx="19" cy="9" r="2.5" fill={mint} />
        </svg>
        <div style={{ fontSize: 44, fontWeight: 700, letterSpacing: -2, marginLeft: 16 }}>
          InferWise
        </div>
        <div style={{ display: "flex", color: muted, fontSize: 27, marginLeft: "auto" }}>
          LLM cost report · {count} {count === 1 ? "workload" : "workloads"}
        </div>
      </div>
      <div
        style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "space-between" }}
      >
        <div style={{ display: "flex", flexDirection: "column", width: 600 }}>
          <div style={{ fontSize: 37 }}>Estimated monthly savings</div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              height: 164,
              whiteSpace: "nowrap",
              fontSize: fit(monthly, 600, 128),
              fontWeight: 700,
              letterSpacing: "-0.018em",
              color: mint,
            }}
          >
            {monthly}
          </div>
          <div style={{ color: muted, fontSize: fit(annual, 600, 36) }}>{annual}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", width: 438 }}>
          <Ribbon remaining={report.current ? report.optimized / report.current : 1} />
          <div
            style={{ display: "flex", justifyContent: "space-between", color: muted, fontSize: 24 }}
          >
            <div>Current</div>
            <div>Optimized</div>
          </div>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              fontWeight: 700,
              fontSize: priceSize,
            }}
          >
            <div>{current}</div>
            <div style={{ color: mint }}>{optimized}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
