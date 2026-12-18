import { ImageResponse } from "next/og";
import { createElement } from "react";
import { ReportCard } from "../../../../components/ReportCard";
import { readReport } from "../../../../domain/share";

export async function GET(_request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const data = readReport(token);
  if (!data) return new Response("Report not found", { status: 404 });
  return new ImageResponse(
    createElement(ReportCard, { report: data.report, count: data.lines.length }),
    {
      width: 1200,
      height: 630,
      headers: {
        "Cache-Control": "public, max-age=3600, s-maxage=86400",
        "X-Robots-Tag": "noindex",
      },
    },
  );
}
