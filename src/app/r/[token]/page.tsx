import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ReportView } from "../../../components/Report";
import { readReport } from "../../../domain/share";

type Props = { params: Promise<{ token: string }> };

// Share one calculation between the page and the crawler metadata for this request.
const loadReport = cache((token: string) => readReport(token) ?? notFound());

function publicOrigin() {
  if (process.env.SITE_URL) return new URL(process.env.SITE_URL).origin;
  const host =
    process.env.VERCEL_ENV === "production"
      ? (process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL)
      : process.env.VERCEL_URL;
  return host ? `https://${host}` : `http://localhost:${process.env.PORT ?? 3000}`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  const { report, lines } = loadReport(token);
  const price = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  const title = `${price.format(report.monthlySavings)} in estimated monthly savings | InferWise`;
  const description = `Compare ${price.format(report.current)} now with ${price.format(report.optimized)} per month after changes to ${lines.length} ${lines.length === 1 ? "workload" : "workloads"}.`;
  const url = `${publicOrigin()}/r/${token}`;
  const image = { url: `${url}/preview`, width: 1200, height: 630, alt: title };
  return {
    title,
    description,
    robots: { index: false, follow: false },
    referrer: "no-referrer",
    alternates: { canonical: url },
    openGraph: { title, description, siteName: "InferWise", type: "website", url, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function SharedReport({ params }: Props) {
  const { token } = await params;
  const { lines, report } = loadReport(token);
  return (
    <>
      <header className="nav">
        <div className="wrap">
          <a className="brand" href="/" aria-label="InferWise home">
            <span aria-hidden="true" />
            InferWise
          </a>
          <a className="add" href="/calculator">
            Try your own workload <ArrowRight size={16} aria-hidden="true" />
          </a>
        </div>
      </header>
      <main className="wrap">
        <ReportView lines={lines} report={report} />
      </main>
    </>
  );
}
